from datetime import UTC, datetime, timedelta
from typing import Any, Protocol
from uuid import UUID

from sqlalchemy import select, text
from sqlalchemy.orm import Session

from app.db.models import Job


class JobDispatcher(Protocol):
    """Queue seam so Temporal can replace Postgres SKIP LOCKED jobs later."""

    def enqueue(
        self,
        db: Session,
        *,
        job_type: str,
        client_id: UUID,
        payload: dict[str, Any],
        max_attempts: int = 3,
    ) -> Job: ...

    def claim_next(self, db: Session) -> Job | None: ...

    def mark_completed(self, db: Session, job_id: UUID) -> None: ...

    def mark_failed(self, db: Session, job_id: UUID, error: str) -> str: ...


class PostgresJobDispatcher:
    def enqueue(
        self,
        db: Session,
        *,
        job_type: str,
        client_id: UUID,
        payload: dict[str, Any],
        max_attempts: int = 3,
    ) -> Job:
        job = Job(
            job_type=job_type,
            client_id=client_id,
            payload=payload,
            status="pending",
            attempts=0,
            max_attempts=max_attempts,
        )
        db.add(job)
        db.flush()
        return job

    def claim_next(self, db: Session) -> Job | None:
        now = datetime.now(UTC)
        row = db.execute(
            text(
                """
                SELECT id FROM jobs
                WHERE status IN ('pending', 'failed')
                  AND run_after <= :now
                ORDER BY created_at ASC
                FOR UPDATE SKIP LOCKED
                LIMIT 1
                """
            ),
            {"now": now},
        ).first()
        if row is None:
            return None

        job = db.get(Job, row.id)
        if job is None:
            return None
        job.status = "processing"
        job.attempts += 1
        job.updated_at = now
        db.flush()
        return job

    def mark_completed(self, db: Session, job_id: UUID) -> None:
        job = db.scalar(select(Job).where(Job.id == job_id))
        if job is not None:
            job.status = "completed"
            job.last_error = None
            job.updated_at = datetime.now(UTC)

    def mark_failed(self, db: Session, job_id: UUID, error: str) -> str:
        job = db.scalar(select(Job).where(Job.id == job_id))
        if job is None:
            return "missing"
        now = datetime.now(UTC)
        job.last_error = error[:2000]
        job.updated_at = now
        if job.attempts >= job.max_attempts:
            job.status = "dead"
        else:
            backoff_seconds = min(300, 5 * (2 ** max(0, job.attempts - 1)))
            job.status = "failed"
            job.run_after = now + timedelta(seconds=backoff_seconds)
        return job.status
