import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select, text
from sqlalchemy.engine import Engine
from sqlalchemy.exc import DBAPIError
from sqlalchemy.orm import Session

from app.core.rls import RLSContext, apply_rls_context
from app.db.models import AuditLog, Client, ClientActionPolicy, User
from tests.conftest import login_and_get_tokens


def test_app_role_is_non_superuser_and_nobypassrls(owner_engine: Engine) -> None:
    with owner_engine.connect() as conn:
        row = conn.execute(
            text(
                "SELECT rolsuper, rolbypassrls FROM pg_roles WHERE rolname = 'nightshift_app'"
            )
        ).one()
    assert row.rolsuper is False
    assert row.rolbypassrls is False


def test_rls_fail_closed_without_session_context(
    app_engine: Engine,
    seed_two_clients_and_users: dict,
) -> None:
    with Session(app_engine) as db:
        assert db.scalars(select(Client)).all() == []
        assert db.scalars(select(User)).all() == []
        assert db.scalars(select(ClientActionPolicy)).all() == []
        assert db.scalars(select(AuditLog)).all() == []


def test_rls_sql_single_client_isolation_and_ai_scope_simulation(
    app_engine: Engine,
    seed_two_clients_and_users: dict,
) -> None:
    client_a_id = seed_two_clients_and_users["client_a_id"]
    client_b_id = seed_two_clients_and_users["client_b_id"]
    tech_id = seed_two_clients_and_users["msp_tech_id"]

    # Even an MSP technician pinned to msp_scope='single' + client_a sees ONLY client_a
    with Session(app_engine) as db:
        apply_rls_context(
            db,
            RLSContext(
                role="msp_technician",
                user_id=str(tech_id),
                client_id=str(client_a_id),
                msp_scope="single",
            ),
        )
        visible_clients = db.scalars(select(Client)).all()
        assert [c.id for c in visible_clients] == [client_a_id]

        visible_policies = db.scalars(select(ClientActionPolicy)).all()
        assert len(visible_policies) == 4
        assert all(p.client_id == client_a_id for p in visible_policies)

        visible_users = db.scalars(select(User)).all()
        assert all(u.client_id == client_a_id or u.id == tech_id for u in visible_users)
        assert all(u.client_id != client_b_id for u in visible_users)


def test_rls_blocks_cross_tenant_http_api_access(
    client: TestClient,
    seed_two_clients_and_users: dict,
) -> None:
    password = seed_two_clients_and_users["password"]
    client_a_id = str(seed_two_clients_and_users["client_a_id"])
    client_b_id = str(seed_two_clients_and_users["client_b_id"])

    alpha_tok = login_and_get_tokens(client, "lead@alpha.example", password)["access_token"]
    beta_tok = login_and_get_tokens(client, "lead@beta.example", password)["access_token"]

    # Alpha sees only Alpha in /clients
    alpha_clients = client.get(
        "/api/v1/clients", headers={"Authorization": f"Bearer {alpha_tok}"}
    )
    assert alpha_clients.status_code == 200
    assert [c["id"] for c in alpha_clients.json()] == [client_a_id]

    # Alpha cannot fetch Beta by ID or read Beta policies
    assert (
        client.get(
            f"/api/v1/clients/{client_b_id}",
            headers={"Authorization": f"Bearer {alpha_tok}"},
        ).status_code
        == 404
    )
    assert (
        client.get(
            f"/api/v1/clients/{client_b_id}/policies",
            headers={"Authorization": f"Bearer {alpha_tok}"},
        ).status_code
        == 404
    )

    # Alpha sees only Alpha users
    alpha_users = client.get(
        "/api/v1/users", headers={"Authorization": f"Bearer {alpha_tok}"}
    )
    assert alpha_users.status_code == 200
    emails = {u["email"] for u in alpha_users.json()}
    assert "lead@alpha.example" in emails
    assert "md@alpha.example" in emails
    assert "lead@beta.example" not in emails

    # Beta querying audit logs with ?client_id=client_a_id gets 0 Alpha logs
    beta_logs = client.get(
        f"/api/v1/audit-logs?client_id={client_a_id}",
        headers={"Authorization": f"Bearer {beta_tok}"},
    )
    assert beta_logs.status_code == 200
    assert beta_logs.json() == []


def test_cross_tenant_audit_write_denied_by_db_function(
    app_engine: Engine,
    seed_two_clients_and_users: dict,
) -> None:
    client_a_id = seed_two_clients_and_users["client_a_id"]
    client_b_id = seed_two_clients_and_users["client_b_id"]
    alpha_lead_id = seed_two_clients_and_users["alpha_lead_id"]

    with pytest.raises(DBAPIError, match="cross-tenant audit write denied"):
        with Session(app_engine) as db:
            apply_rls_context(
                db,
                RLSContext(
                    role="client_it_lead",
                    user_id=str(alpha_lead_id),
                    client_id=str(client_a_id),
                    msp_scope="single",
                ),
            )
            db.execute(
                text(
                    "SELECT fn_write_audit_log("
                    "CAST(:uid AS uuid), 'lead@alpha.example', 'client_it_lead', "
                    "CAST(:cid AS uuid), 'spoof.attempt', 'client', 'b', "
                    "'success', NULL, '{}'::jsonb)"
                ),
                {"uid": str(alpha_lead_id), "cid": str(client_b_id)},
            )
