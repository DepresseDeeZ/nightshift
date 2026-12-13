from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.engine import Engine
from sqlalchemy.orm import Session

from app.core.rls import RLSContext, apply_rls_context
from app.db.models import Client, SimulatorRun, SimulatorScenario
from tests.conftest import login_and_get_tokens


def test_ocsf_ingestion_all_event_types_and_idempotency(
    client: TestClient,
    seed_two_clients_and_users: dict,
) -> None:
    password = seed_two_clients_and_users["password"]
    client_a_id = str(seed_two_clients_and_users["client_a_id"])
    tech_tok = login_and_get_tokens(client, "tech@nightshift.example", password)["access_token"]
    headers = {"Authorization": f"Bearer {tech_tok}"}

    payload = {
        "events": [
            {
                "client_id": client_a_id,
                "external_event_id": "evt-signin-1",
                "source_provider": "entra",
                "event_type": "sign_in",
                "severity_id": 4,
                "message": "Impossible travel sign-in",
                "actor_email": "alice@alpha.example",
                "src_ip": "185.220.101.1",
            },
            {
                "client_id": client_a_id,
                "external_event_id": "evt-mfa-1",
                "source_provider": "entra",
                "event_type": "mfa_prompt",
                "severity_id": 4,
                "message": "MFA fatigue prompts",
                "actor_email": "alice@alpha.example",
            },
            {
                "client_id": client_a_id,
                "external_event_id": "evt-rule-1",
                "source_provider": "exchange",
                "event_type": "mailbox_rule",
                "severity_id": 5,
                "message": "External forwarding rule",
                "actor_email": "alice@alpha.example",
                "resource": {"external_forward": True},
            },
            {
                "client_id": client_a_id,
                "external_event_id": "evt-file-1",
                "source_provider": "sharepoint",
                "event_type": "file_access",
                "severity_id": 4,
                "message": "Bulk download",
                "actor_email": "bob@alpha.example",
                "resource": {"file_count": 250},
            },
            {
                "client_id": client_a_id,
                "external_event_id": "evt-edr-1",
                "source_provider": "defender",
                "event_type": "endpoint_alert",
                "severity_id": 5,
                "message": "Trojan detected",
                "device_id": "LT-ALPHA-09",
            },
        ]
    }
    resp = client.post("/api/v1/events/ingest", headers=headers, json=payload)
    assert resp.status_code == 201, resp.text
    assert resp.json()["ingested_count"] == 5
    assert resp.json()["duplicate_count"] == 0

    # Re-ingesting identical external_event_ids is idempotent
    dup_resp = client.post("/api/v1/events/ingest", headers=headers, json=payload)
    assert dup_resp.status_code == 201
    assert dup_resp.json()["ingested_count"] == 0
    assert dup_resp.json()["duplicate_count"] == 5

    # Verify OCSF class_uid mappings
    events = client.get(f"/api/v1/events?client_id={client_a_id}", headers=headers).json()
    by_type = {e["event_type"]: e for e in events}
    assert by_type["sign_in"]["class_uid"] == 3002
    assert by_type["mfa_prompt"]["class_uid"] == 3002
    assert by_type["mailbox_rule"]["class_uid"] == 6003
    assert by_type["file_access"]["class_uid"] == 1001
    assert by_type["endpoint_alert"]["class_uid"] == 2004


def test_simulator_three_clients_and_ground_truth_rls(
    client: TestClient,
    owner_engine: Engine,
    app_engine: Engine,
    seed_two_clients_and_users: dict,
) -> None:
    password = seed_two_clients_and_users["password"]
    with Session(owner_engine) as db:
        db.add_all(
            [
                Client(name="Mittelbau GmbH", slug="mittelbau", country="DE"),
                Client(name="Südwind GmbH", slug="suedwind", country="DE"),
                Client(name="Klarblick GmbH", slug="klarblick", country="AT"),
            ]
        )
        db.commit()

    tech_tok = login_and_get_tokens(client, "tech@nightshift.example", password)["access_token"]
    headers = {"Authorization": f"Bearer {tech_tok}"}

    scenarios_resp = client.get("/api/v1/simulator/scenarios", headers=headers)
    assert scenarios_resp.status_code == 200
    assert len(scenarios_resp.json()) == 8

    run_resp = client.post("/api/v1/simulator/run", headers=headers, json={})
    assert run_resp.status_code == 201, run_resp.text
    runs = run_resp.json()
    assert len(runs) == 8
    assert all(r["case_id"] is not None for r in runs)

    # Single-client AI context MUST NOT be able to read ground truth tables
    client_a_id = seed_two_clients_and_users["client_a_id"]
    with Session(app_engine) as db:
        apply_rls_context(
            db,
            RLSContext(
                role="msp_technician",
                user_id=str(seed_two_clients_and_users["msp_tech_id"]),
                client_id=str(client_a_id),
                msp_scope="single",
            ),
        )
        assert db.scalars(select(SimulatorScenario)).all() == []
        assert db.scalars(select(SimulatorRun)).all() == []

    # Client user cannot call simulator endpoints
    alpha_tok = login_and_get_tokens(client, "lead@alpha.example", password)["access_token"]
    assert (
        client.get(
            "/api/v1/simulator/scenarios",
            headers={"Authorization": f"Bearer {alpha_tok}"},
        ).status_code
        == 403
    )
