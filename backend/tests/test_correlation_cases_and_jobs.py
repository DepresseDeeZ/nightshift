from datetime import UTC, datetime, timedelta
from uuid import UUID

from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.engine import Engine
from sqlalchemy.orm import Session

from app.core.rls import RLSContext, apply_rls_context
from app.db.models import Job
from app.interfaces.job_dispatcher import PostgresJobDispatcher
from tests.conftest import login_and_get_tokens


def test_correlation_ato_chain_queue_sorting_comments_and_feedback(
    client: TestClient,
    seed_two_clients_and_users: dict,
) -> None:
    password = seed_two_clients_and_users["password"]
    client_a_id = str(seed_two_clients_and_users["client_a_id"])
    client_b_id = str(seed_two_clients_and_users["client_b_id"])
    tech_tok = login_and_get_tokens(client, "tech@nightshift.example", password)["access_token"]
    alpha_tok = login_and_get_tokens(client, "lead@alpha.example", password)["access_token"]
    beta_tok = login_and_get_tokens(client, "lead@beta.example", password)["access_token"]
    tech_headers = {"Authorization": f"Bearer {tech_tok}"}

    # Ingest 3-event ATO chain for Client A + 1 low benign event for Client B
    ingest_resp = client.post(
        "/api/v1/events/ingest",
        headers=tech_headers,
        json={
            "events": [
                {
                    "client_id": client_a_id,
                    "external_event_id": "ato-1",
                    "event_type": "sign_in",
                    "severity_id": 4,
                    "message": "Tor sign-in",
                    "actor_email": "victim@alpha.example",
                },
                {
                    "client_id": client_a_id,
                    "external_event_id": "ato-2",
                    "event_type": "mfa_prompt",
                    "severity_id": 4,
                    "message": "6 MFA prompts",
                    "actor_email": "victim@alpha.example",
                },
                {
                    "client_id": client_a_id,
                    "external_event_id": "ato-3",
                    "event_type": "mailbox_rule",
                    "severity_id": 5,
                    "message": "Hidden external forward rule",
                    "actor_email": "victim@alpha.example",
                    "resource": {"external_forward": True},
                },
                {
                    "client_id": client_b_id,
                    "external_event_id": "benign-b-1",
                    "event_type": "sign_in",
                    "severity_id": 2,
                    "message": "Normal travel sign-in",
                    "actor_email": "exec@beta.example",
                },
            ]
        },
    )
    assert ingest_resp.status_code == 201

    queue = client.get("/api/v1/cases", headers=tech_headers).json()
    assert len(queue) == 2
    assert queue[0]["client_id"] == client_a_id
    assert queue[0]["severity"] == "critical"
    assert queue[0]["priority_score"] > queue[1]["priority_score"]

    ato_case_id = queue[0]["id"]
    detail = client.get(f"/api/v1/cases/{ato_case_id}", headers=tech_headers).json()
    assert len(detail["events"]) == 3

    # Internal MSP comment is hidden from Client A, client-visible comment is shown
    client.post(
        f"/api/v1/cases/{ato_case_id}/comments",
        headers=tech_headers,
        json={"body": "Internal SOC note: checking Tor ASN", "is_client_visible": False},
    )
    client.post(
        f"/api/v1/cases/{ato_case_id}/comments",
        headers=tech_headers,
        json={
            "body": "We detected unusual sign-ins on victim@alpha.example.",
            "is_client_visible": True,
        },
    )

    alpha_detail = client.get(
        f"/api/v1/cases/{ato_case_id}",
        headers={"Authorization": f"Bearer {alpha_tok}"},
    )
    assert alpha_detail.status_code == 200
    assert len(alpha_detail.json()["comments"]) == 1
    assert "Internal SOC note" not in alpha_detail.json()["comments"][0]["body"]

    # Client B cannot access Client A's case
    assert (
        client.get(
            f"/api/v1/cases/{ato_case_id}",
            headers={"Authorization": f"Bearer {beta_tok}"},
        ).status_code
        == 404
    )

    # Technician marks case potentially reportable & records feedback
    patch_resp = client.patch(
        f"/api/v1/cases/{ato_case_id}",
        headers=tech_headers,
        json={"status": "investigating", "is_potentially_reportable": True},
    )
    assert patch_resp.status_code == 200
    assert patch_resp.json()["awareness_at"] is not None

    fb_resp = client.post(
        f"/api/v1/cases/{ato_case_id}/feedback",
        headers=tech_headers,
        json={"decision": "agree", "note": "Confirmed ATO chain"},
    )
    assert fb_resp.status_code == 201


def test_job_dispatcher_skip_locked_retry_and_dead_letter(
    app_engine: Engine,
    seed_two_clients_and_users: dict,
) -> None:
    dispatcher = PostgresJobDispatcher()
    client_a_id: UUID = seed_two_clients_and_users["client_a_id"]

    with Session(app_engine) as db:
        apply_rls_context(
            db,
            RLSContext(
                role="msp_technician",
                user_id=None,
                client_id=str(client_a_id),
                msp_scope="single",
            ),
        )
        job = dispatcher.enqueue(
            db,
            job_type="investigate_case",
            client_id=client_a_id,
            payload={"case_id": "test"},
            max_attempts=2,
        )
        job_id = job.id
        db.commit()

    # Attempt 1: claim and fail -> status='failed'
    with Session(app_engine) as db:
        apply_rls_context(
            db, RLSContext(role="msp_technician", client_id=str(client_a_id), msp_scope="single")
        )
        claimed = dispatcher.claim_next(db)
        assert claimed is not None and claimed.attempts == 1
        new_status = dispatcher.mark_failed(db, job_id, "transient timeout")
        assert new_status == "failed"
        # Reset run_after to immediate for deterministic retry test
        claimed.run_after = datetime.now(UTC) - timedelta(seconds=1)
        db.commit()

    # Attempt 2: claim and fail -> status='dead'
    with Session(app_engine) as db:
        apply_rls_context(
            db, RLSContext(role="msp_technician", client_id=str(client_a_id), msp_scope="single")
        )
        claimed2 = dispatcher.claim_next(db)
        assert claimed2 is not None and claimed2.attempts == 2
        final_status = dispatcher.mark_failed(db, job_id, "permanent error")
        assert final_status == "dead"
        db.commit()

    with Session(app_engine) as db:
        apply_rls_context(
            db, RLSContext(role="msp_technician", client_id=str(client_a_id), msp_scope="single")
        )
        assert dispatcher.claim_next(db) is None
        stored = db.scalar(select(Job).where(Job.id == job_id))
        assert stored is not None and stored.status == "dead"
