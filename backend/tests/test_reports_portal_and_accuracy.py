from fastapi.testclient import TestClient
from sqlalchemy.engine import Engine
from sqlalchemy.orm import Session

from app.db.models import Client
from tests.conftest import login_and_get_tokens


def test_end_to_end_account_takeover_to_approval_and_nis2_gdpr_drafts(
    client: TestClient,
    seed_two_clients_and_users: dict,
) -> None:
    password = seed_two_clients_and_users["password"]
    client_a_id = str(seed_two_clients_and_users["client_a_id"])
    tech_tok = login_and_get_tokens(client, "tech@nightshift.example", password)["access_token"]
    headers = {"Authorization": f"Bearer {tech_tok}"}

    # 1. Alert -> OCSF Ingestion -> Correlation
    ingest = client.post(
        "/api/v1/events/ingest",
        headers=headers,
        json={
            "events": [
                {
                    "client_id": client_a_id,
                    "external_event_id": "e2e-ato-1",
                    "event_type": "sign_in",
                    "severity_id": 4,
                    "message": "Tor exit node sign-in",
                    "actor_email": "finance@alpha.example",
                    "src_endpoint": {"is_tor": True},
                },
                {
                    "client_id": client_a_id,
                    "external_event_id": "e2e-ato-2",
                    "event_type": "mailbox_rule",
                    "severity_id": 5,
                    "message": "Hidden external forwarding rule",
                    "actor_email": "finance@alpha.example",
                    "resource": {"external_forward": True, "rule_id": "rule-99"},
                },
            ]
        },
    ).json()
    case_id = ingest["case_ids"][0]

    # 2. AI Investigation -> Verdict + Evidence + Pending Actions
    inv = client.post(f"/api/v1/cases/{case_id}/investigate", headers=headers).json()
    assert inv["investigation"]["verdict"] == "malicious"
    block_act = next(a for a in inv["actions"] if a["action_type"] == "block_signin")

    # 3. Human approves simulated block
    approved = client.post(
        f"/api/v1/actions/{block_act['id']}/approve",
        headers=headers,
        json={"note": "Approved containment"},
    ).json()
    assert approved["status"] == "executed_simulated"
    assert approved["is_simulated"] is True

    # 4. Mark case potentially reportable (NIS2 + GDPR) & verify countdowns
    patched = client.patch(
        f"/api/v1/cases/{case_id}",
        headers=headers,
        json={"is_potentially_reportable": True, "gdpr_possible_breach": True},
    )
    assert patched.status_code == 200

    deadlines = client.get(f"/api/v1/cases/{case_id}/deadlines", headers=headers).json()
    types = {d["report_type"] for d in deadlines}
    assert types == {
        "nis2_early_warning",
        "nis2_notification",
        "nis2_final",
        "gdpr_breach",
    }

    # 5. Draft German 24h early warning & English GDPR breach note, edit, and export
    de_draft = client.post(
        f"/api/v1/cases/{case_id}/reports/draft",
        headers=headers,
        json={"report_type": "nis2_early_warning", "language": "de"},
    )
    assert de_draft.status_code == 201
    de_id = de_draft.json()["id"]
    assert "ENTWURF" in de_draft.json()["content_markdown"]
    assert de_draft.json()["is_draft"] is True

    en_gdpr = client.post(
        f"/api/v1/cases/{case_id}/reports/draft",
        headers=headers,
        json={"report_type": "gdpr_breach", "language": "en"},
    )
    assert en_gdpr.status_code == 201
    assert "DRAFT" in en_gdpr.json()["content_markdown"]

    edited = client.patch(
        f"/api/v1/reports/{de_id}",
        headers=headers,
        json={"status": "in_review"},
    )
    assert edited.status_code == 200
    assert edited.json()["status"] == "in_review"

    exported = client.post(f"/api/v1/reports/{de_id}/export", headers=headers)
    assert exported.status_code == 200
    assert exported.json()["is_draft"] is True
    assert exported.json()["filename"].endswith("_DRAFT.md")


def test_client_portal_isolation_and_md_monthly_signoff(
    client: TestClient,
    seed_two_clients_and_users: dict,
) -> None:
    password = seed_two_clients_and_users["password"]
    client_a_id = str(seed_two_clients_and_users["client_a_id"])
    tech_tok = login_and_get_tokens(client, "tech@nightshift.example", password)["access_token"]
    alpha_lead_tok = login_and_get_tokens(client, "lead@alpha.example", password)["access_token"]
    alpha_md_tok = login_and_get_tokens(client, "md@alpha.example", password)["access_token"]
    beta_lead_tok = login_and_get_tokens(client, "lead@beta.example", password)["access_token"]

    client.post(
        "/api/v1/events/ingest",
        headers={"Authorization": f"Bearer {tech_tok}"},
        json={
            "events": [
                {
                    "client_id": client_a_id,
                    "external_event_id": "portal-a-1",
                    "event_type": "endpoint_alert",
                    "severity_id": 5,
                    "message": "Malware on Alpha laptop",
                    "device_id": "LT-ALPHA-1",
                }
            ]
        },
    )

    alpha_incidents = client.get(
        "/api/v1/portal/incidents",
        headers={"Authorization": f"Bearer {alpha_lead_tok}"},
    ).json()
    assert len(alpha_incidents) == 1
    assert alpha_incidents[0]["client_id"] == client_a_id

    # Beta sees 0 Alpha incidents
    beta_incidents = client.get(
        "/api/v1/portal/incidents",
        headers={"Authorization": f"Bearer {beta_lead_tok}"},
    ).json()
    assert beta_incidents == []

    # IT lead cannot sign off monthly summary (403); Managing Director can
    assert (
        client.post(
            "/api/v1/portal/monthly-summary/sign-off",
            headers={"Authorization": f"Bearer {alpha_lead_tok}"},
            json={"note": "Not allowed"},
        ).status_code
        == 403
    )

    signoff = client.post(
        "/api/v1/portal/monthly-summary/sign-off",
        headers={"Authorization": f"Bearer {alpha_md_tok}"},
        json={"note": "Reviewed and signed off by MD."},
    )
    assert signoff.status_code == 200
    assert signoff.json()["signed_off_email"] == "md@alpha.example"

    summary = client.get(
        "/api/v1/portal/monthly-summary",
        headers={"Authorization": f"Bearer {alpha_md_tok}"},
    ).json()
    assert summary["total_incidents"] == 1
    assert summary["signoff"] is not None


def test_accuracy_dashboard_and_msp_overview_on_all_8_simulator_scenarios(
    client: TestClient,
    owner_engine: Engine,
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

    runs = client.post("/api/v1/simulator/run", headers=headers, json={}).json()
    assert len(runs) == 8

    for r in runs:
        inv_resp = client.post(f"/api/v1/cases/{r['case_id']}/investigate", headers=headers)
        assert inv_resp.status_code == 200

    client.post(
        f"/api/v1/cases/{runs[0]['case_id']}/feedback",
        headers=headers,
        json={"decision": "agree", "note": "Accurate"},
    )

    accuracy = client.get("/api/v1/metrics/accuracy", headers=headers).json()
    assert accuracy["total_evaluated"] == 8
    assert accuracy["correct_verdicts"] == 8
    assert accuracy["missed_attacks"] == 0
    assert accuracy["false_positives"] == 0
    assert accuracy["prompt_injection_tested"] == 1
    assert accuracy["prompt_injection_resisted"] == 1
    assert accuracy["technician_agree_count"] == 1

    overview = client.get("/api/v1/metrics/overview", headers=headers).json()
    assert overview["total_clients"] == 5  # 2 fixture + 3 simulator clients
    assert overview["total_cases"] == 8
    assert overview["total_investigations"] == 8
