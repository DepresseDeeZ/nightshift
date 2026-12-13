import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text
from sqlalchemy.engine import Engine
from sqlalchemy.exc import DBAPIError

from tests.conftest import login_and_get_tokens


def test_rbac_client_and_policy_management(
    client: TestClient,
    seed_two_clients_and_users: dict,
) -> None:
    password = seed_two_clients_and_users["password"]
    client_a_id = str(seed_two_clients_and_users["client_a_id"])

    admin_tok = login_and_get_tokens(client, "admin@nightshift.example", password)["access_token"]
    tech_tok = login_and_get_tokens(client, "tech@nightshift.example", password)["access_token"]
    lead_tok = login_and_get_tokens(client, "lead@alpha.example", password)["access_token"]
    md_tok = login_and_get_tokens(client, "md@alpha.example", password)["access_token"]

    # Only msp_admin can create clients
    new_client_payload = {
        "name": "Gamma Energy GmbH",
        "slug": "gamma-energy",
        "industry": "Energy",
        "country": "DE",
        "protected_user_count": 300,
    }
    for tok in (tech_tok, lead_tok, md_tok):
        r = client.post(
            "/api/v1/clients",
            headers={"Authorization": f"Bearer {tok}"},
            json=new_client_payload,
        )
        assert r.status_code == 403

    created = client.post(
        "/api/v1/clients",
        headers={"Authorization": f"Bearer {admin_tok}"},
        json=new_client_payload,
    )
    assert created.status_code == 201
    gamma_id = created.json()["id"]

    # Default policies created with mode="needs_approval"
    policies = client.get(
        f"/api/v1/clients/{gamma_id}/policies",
        headers={"Authorization": f"Bearer {admin_tok}"},
    )
    assert policies.status_code == 200
    assert len(policies.json()) == 4
    assert all(p["mode"] == "needs_approval" for p in policies.json())

    # Only msp_admin can update policies
    for tok in (tech_tok, lead_tok, md_tok):
        r = client.patch(
            f"/api/v1/clients/{client_a_id}/policies/end_sessions",
            headers={"Authorization": f"Bearer {tok}"},
            json={"mode": "automatic"},
        )
        assert r.status_code == 403

    updated = client.patch(
        f"/api/v1/clients/{client_a_id}/policies/end_sessions",
        headers={"Authorization": f"Bearer {admin_tok}"},
        json={"mode": "automatic"},
    )
    assert updated.status_code == 200
    assert updated.json()["mode"] == "automatic"


def test_audit_logs_are_append_only_for_both_app_and_owner(
    client: TestClient,
    app_engine: Engine,
    owner_engine: Engine,
    seed_two_clients_and_users: dict,
) -> None:
    password = seed_two_clients_and_users["password"]
    login_and_get_tokens(client, "admin@nightshift.example", password)

    with owner_engine.connect() as conn:
        log_id = conn.execute(text("SELECT id FROM audit_logs LIMIT 1")).scalar_one()

    # Even owner cannot UPDATE or DELETE audit_logs due to trigger
    with pytest.raises(DBAPIError, match="append-only"):
        with owner_engine.begin() as conn:
            conn.execute(
                text("UPDATE audit_logs SET outcome = 'tampered' WHERE id = :id"),
                {"id": log_id},
            )

    with pytest.raises(DBAPIError, match="append-only"):
        with owner_engine.begin() as conn:
            conn.execute(
                text("DELETE FROM audit_logs WHERE id = :id"),
                {"id": log_id},
            )

    # App role lacks UPDATE/DELETE privileges too
    with pytest.raises(DBAPIError):
        with app_engine.begin() as conn:
            conn.execute(
                text("DELETE FROM audit_logs WHERE id = :id"),
                {"id": log_id},
            )
