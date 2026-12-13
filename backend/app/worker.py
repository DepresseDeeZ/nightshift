import logging
import signal
import time
from collections.abc import Callable
from uuid import UUID

from sqlalchemy.orm import Session

from app.core.rls import RLSContext, apply_rls_context
from app.db.session import get_session_factory
from app.interfaces.job_dispatcher import PostgresJobDispatcher
from app.modules.ai_agent.service import investigate_case

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
logger = logging.getLogger("nightshift.worker")

JobHandler = Callable[[Session, UUID, dict], None]
_JOB_HANDLERS: dict[str, JobHandler] = {}
_dispatcher = PostgresJobDispatcher()
_running = True


def register_job_handler(job_type: str, handler: JobHandler) -> None:
    _JOB_HANDLERS[job_type] = handler


def _handle_noop(db: Session, client_id: UUID, payload: dict) -> None:
    logger.info("Processed noop job for client=%s payload=%s", client_id, payload)


def _handle_investigate_case(db: Session, client_id: UUID, payload: dict) -> None:
    case_id = UUID(str(payload["case_id"]))
    investigate_case(
        db,
        case_id=case_id,
        actor_user_id=None,
        actor_email="worker@nightshift.local",
        actor_role="msp_technician",
        ip_address=None,
    )


register_job_handler("noop", _handle_noop)
register_job_handler("investigate_case", _handle_investigate_case)


def process_one_job(session_factory=None) -> bool:
    factory = session_factory or get_session_factory()
    with factory() as claim_db:
        apply_rls_context(
            claim_db,
            RLSContext(role="msp_technician", user_id=None, client_id=None, msp_scope="all"),
        )
        job = _dispatcher.claim_next(claim_db)
        if job is None:
            claim_db.commit()
            return False
        job_id = job.id
        job_type = job.job_type
        client_id = job.client_id
        payload = dict(job.payload)
        claim_db.commit()

    handler = _JOB_HANDLERS.get(job_type)
    if handler is None:
        with factory() as fail_db:
            apply_rls_context(
                fail_db,
                RLSContext(
                    role="msp_technician",
                    user_id=None,
                    client_id=str(client_id),
                    msp_scope="single",
                ),
            )
            _dispatcher.mark_failed(fail_db, job_id, f"Unknown job_type: {job_type}")
            fail_db.commit()
        return True

    try:
        with factory() as work_db:
            # Always bind worker execution to a single client context
            apply_rls_context(
                work_db,
                RLSContext(
                    role="msp_technician",
                    user_id=None,
                    client_id=str(client_id),
                    msp_scope="single",
                ),
            )
            handler(work_db, client_id, payload)
            _dispatcher.mark_completed(work_db, job_id)
            work_db.commit()
    except Exception as exc:
        logger.exception("Job %s (%s) failed", job_id, job_type)
        with factory() as fail_db:
            apply_rls_context(
                fail_db,
                RLSContext(
                    role="msp_technician",
                    user_id=None,
                    client_id=str(client_id),
                    msp_scope="single",
                ),
            )
            _dispatcher.mark_failed(fail_db, job_id, str(exc))
            fail_db.commit()
    return True


def _stop_handler(_signum, _frame) -> None:
    global _running
    _running = False


def run_worker_loop(poll_interval_seconds: float = 2.0) -> None:
    signal.signal(signal.SIGTERM, _stop_handler)
    signal.signal(signal.SIGINT, _stop_handler)
    logger.info("NightShift worker started")
    while _running:
        try:
            processed = process_one_job()
        except Exception as exc:
            logger.warning("Worker poll error (waiting for DB/migrations): %s", exc)
            processed = False
        if not processed:
            time.sleep(poll_interval_seconds)
    logger.info("NightShift worker stopped")


if __name__ == "__main__":
    run_worker_loop()
