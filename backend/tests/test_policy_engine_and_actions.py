from fastapi.testclient import TestClient

from tests.conftest import login_and_get_tokens


def test_default_needs_approval_workflow_approve_and_reject(
    client: TestClient,
    seed_two_clients_and_users: dict,
) -> None:
    password = seed_two_clients_and_users["password"]
    client_a_id = str(seed_two_clients_and_users["client_a_id"])
    tech_tok = login_and_get_tokens(client, "tech@nightshift.example", password)["access_token"]
    headers = {"Authorization": f"Bearer {tech_tok}"}

    ingest = client.post(
        "/api/v1/events/ingest",
        headers=headers,
        json={
            "events": [
                {
                    "client_id": client_a_id,
                    "external_event_id": "pol-ato-1",
                    "event_type": "sign_in",
                    "severity_id": 4,
                    "message": "Tor sign-in",
                    "actor_email": "clerk@alpha.example",
                },
                {
                    "client_id": client_a_id,
                    "external_event_id": "pol-ato-2",
                    "event_type": "mfa_prompt",
                    "severity_id": 4,
                    "message": "MFA fatigue",
                    "actor_email": "clerk@alpha.example",
                },
            ]
        },
    ).json()
    case_id = ingest["case_ids"][0]

    inv = client.post(f"/api/v1/cases/{case_id}/investigate", headers=headers).json()
    actions = inv["actions"]
    assert len(actions) == 2
    assert all(a["status"] == "pending_approval" for a in actions)
    assert all(a["is_simulated"] is True for a in actions)

    approvals = client.get("/api/v1/approvals", headers=headers).json()
    assert len(approvals) == 2

    # Approve first action -> executed_simulated
    approved = client.post(
        f"/api/v1/actions/{actions[0]['id']}/approve",
        headers=headers,
        json={"note": "Confirmed with IT lead"},
    )
    assert approved.status_code == 200
    assert approved.json()["status"] == "executed_simulated"
    assert approved.json()["execution_result"]["simulated"] is True

    # Reject second action -> rejected
    rejected = client.post(
        f"/api/v1/actions/{actions[1]['id']}/reject",
        headers=headers,
        json={"note": "Hold block until morning"},
    )
    assert rejected.status_code == 200
    assert rejected.json()["status"] == "rejected"


def test_forbidden_policy_blocks_action_and_prevents_approval(
    client: TestClient,
    seed_two_clients_and_users: dict,
) -> None:
    password = seed_two_clients_and_users["password"]
    client_a_id = str(seed_two_clients_and_users["client_a_id"])
    admin_tok = login_and_get_tokens(client, "admin@nightshift.example", password)["access_token"]
    tech_tok = login_and_get_tokens(client, "tech@nightshift.example", password)["access_token"]

    # Set isolate_device to forbidden
    upd = client.patch(
        f"/api/v1/clients/{client_a_id}/policies/isolate_device",
        headers={"Authorization": f"Bearer {admin_tok}"},
        json={"mode": "forbidden"},
    )
    assert upd.status_code == 200

    ingest = client.post(
        "/api/v1/events/ingest",
        headers={"Authorization": f"Bearer {tech_tok}"},
        json={
            "events": [
                {
                    "client_id": client_a_id,
                    "external_event_id": "pol-forbid-1",
                    "event_type": "endpoint_alert",
                    "severity_id": 5,
                    "message": "Trojan dropper",
                    "device_id": "LT-PROD-01",
                }
            ]
        },
    ).json()
    inv = client.post(
        f"/api/v1/cases/{ingest['case_ids'][0]}/investigate",
        headers={"Authorization": f"Bearer {tech_tok}"},
    ).json()
    isolate_act = next(a for a in inv["actions"] if a["action_type"] == "isolate_device")
    assert isolate_act["status"] == "blocked_by_policy"

    # Attempting to approve a blocked action fails with 409
    approve_resp = client.post(
        f"/api/v1/actions/{isolate_act['id']}/approve",
        headers={"Authorization": f"Bearer {tech_tok}"},
        json={"note": "try override"},
    )
    assert approve_resp.status_code == 409


def test_automatic_policy_executes_simulated_but_downgrades_protected_vip(
    client: TestClient,
    seed_two_clients_and_users: dict,
) -> None:
    password = seed_two_clients_and_users["password"]
    client_a_id = str(seed_two_clients_and_users["client_a_id"])
    admin_tok = login_and_get_tokens(client, "admin@nightshift.example", password)["access_token"]
    tech_tok = login_and_get_tokens(client, "tech@nightshift.example", password)["access_token"]

    # Enable automatic for end_sessions with protected VIP role
    client.patch(
        f"/api/v1/clients/{client_a_id}/policies/end_sessions",
        headers={"Authorization": f"Bearer {admin_tok}"},
        json={
            "mode": "automatic",
            "protected_targets": {"vip_roles": ["managing_director"], "emails": []},
        },
    )

    # 1) Normal user -> automatic executes simulated immediately
    norm_ingest = client.post(
        "/api/v1/events/ingest",
        headers={"Authorization": f"Bearer {tech_tok}"},
        json={
            "events": [
                {
                    "client_id": client_a_id,
                    "external_event_id": "auto-norm-1",
                    "event_type": "sign_in",
                    "severity_id": 4,
                    "message": "Tor sign-in",
                    "actor_email": "staff@alpha.example",
                    "actor": {"role": "staff"},
                },
                {
                    "client_id": client_a_id,
                    "external_event_id": "auto-norm-2",
                    "event_type": "mfa_prompt",
                    "severity_id": 4,
                    "message": "MFA fatigue",
                    "actor_email": "staff@alpha.example",
                },
            ]
        },
    ).json()
    norm_inv = client.post(
        f"/api/v1/cases/{norm_ingest['case_ids'][0]}/investigate",
        headers={"Authorization": f"Bearer {tech_tok}"},
    ).json()
    norm_end = next(a for a in norm_inv["actions"] if a["action_type"] == "end_sessions")
    assert norm_end["status"] == "executed_simulated"
    assert norm_end["execution_result"]["simulated"] is True

    # 2) Protected VIP managing_director -> downgraded to pending_approval
    vip_ingest = client.post(
        "/api/v1/events/ingest",
        headers={"Authorization": f"Bearer {tech_tok}"},
        json={
            "events": [
                {
                    "client_id": client_a_id,
                    "external_event_id": "auto-vip-1",
                    "event_type": "sign_in",
                    "severity_id": 4,
                    "message": "Tor sign-in",
                    "actor_email": "md@alpha.example",
                    "actor": {"role": "managing_director"},
                },
                {
                    "client_id": client_a_id,
                    "external_event_id": "auto-vip-2",
                    "event_type": "mfa_prompt",
                    "severity_id": 4,
                    "message": "MFA fatigue",
                    "actor_email": "md@alpha.example",
                },
            ]
        },
    ).json()
    vip_inv = client.post(
        f"/api/v1/cases/{vip_ingest['case_ids'][0]}/investigate",
        headers={"Authorization": f"Bearer {tech_tok}"},
    ).json()
    vip_end = next(a for a in vip_inv["actions"] if a["action_type"] == "end_sessions")
    assert vip_end["status"] == "pending_approval"
    assert vip_end["execution_result"]["downgraded_from_automatic"] is True


def test_rls_and_rbac_on_investigations_and_actions(
    client: TestClient,
    seed_two_clients_and_users: dict,
) -> None:
    password = seed_two_clients_and_users["password"]
    client_a_id = str(seed_two_clients_and_users["client_a_id"])
    tech_tok = login_and_get_tokens(client, "tech@nightshift.example", password)["access_token"]
    alpha_tok = login_and_get_tokens(client, "lead@alpha.example", password)["access_token"]
    beta_tok = login_and_get_tokens(client, "lead@beta.example", password)["access_token"]

    ingest = client.post(
        "/api/v1/events/ingest",
        headers={"Authorization": f"Bearer {tech_tok}"},
        json={
            "events": [
                {
                    "client_id": client_a_id,
                    "external_event_id": "rbac-a-1",
                    "event_type": "endpoint_alert",
                    "severity_id": 5,
                    "message": "Trojan",
                    "device_id": "LT-A-1",
                }
            ]
        },
    ).json()
    case_id = ingest["case_ids"][0]
    client.post(
        f"/api/v1/cases/{case_id}/investigate",
        headers={"Authorization": f"Bearer {tech_tok}"},
    )

    # Client A can read its own investigation, Client B gets 404
    assert (
        client.get(
            f"/api/v1/cases/{case_id}/investigations",
            headers={"Authorization": f"Bearer {alpha_tok}"},
        ).status_code
        == 200
    )
    assert (
        client.get(
            f"/api/v1/cases/{case_id}/investigations",
            headers={"Authorization": f"Bearer {beta_tok}"},
        ).status_code
        == 404
    )

    # Client users cannot trigger investigations or view MSP approvals queue
    assert (
        client.post(
            f"/api/v1/cases/{case_id}/investigate",
            headers={"Authorization": f"Bearer {alpha_tok}"},
        ).status_code
        == 403
    )
    assert (
        client.get(
            "/api/v1/approvals",
            headers={"Authorization": f"Bearer {alpha_tok}"},
        ).status_code
        == 403
    )
