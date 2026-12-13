import os
from collections.abc import Generator

import pytest
from alembic import command
from alembic.config import Config
from fastapi.testclient import TestClient
from sqlalchemy import text
from sqlalchemy.engine import Engine
from sqlalchemy.orm import Session

# Point app settings to the dedicated test database BEFORE importing app modules
os.environ["APP_ENV"] = "test"
os.environ["DATABASE_URL"] = os.environ.get(
    "DATABASE_TEST_URL",
    "postgresql+psycopg://nightshift_app:nightshift_app_dev_only@postgres:5432/nightshift_test",
)
os.environ["DATABASE_OWNER_URL"] = os.environ.get(
    "DATABASE_TEST_OWNER_URL",
    "postgresql+psycopg://nightshift_owner:nightshift_owner_dev_only@postgres:5432/nightshift_test",
)

from app.core.config import get_settings  # noqa: E402
from app.core.rate_limit import rate_limiter  # noqa: E402
from app.core.security import hash_password  # noqa: E402
from app.db.models import Client, ClientActionPolicy, User  # noqa: E402
from app.db.session import get_app_engine, get_owner_engine  # noqa: E402
from app.main import app  # noqa: E402

get_settings.cache_clear()
get_app_engine.cache_clear()
get_owner_engine.cache_clear()


@pytest.fixture(scope="session", autouse=True)
def apply_test_migrations() -> None:
    alembic_cfg = Config("alembic.ini")
    alembic_cfg.set_main_option("sqlalchemy.url", get_settings().database_owner_url)
    command.upgrade(alembic_cfg, "head")


@pytest.fixture(scope="session")
def owner_engine() -> Engine:
    return get_owner_engine()


@pytest.fixture(scope="session")
def app_engine() -> Engine:
    return get_app_engine()


@pytest.fixture(autouse=True)
def clean_db_and_rate_limiter(owner_engine: Engine) -> Generator[None, None, None]:
    rate_limiter.reset()
    with owner_engine.begin() as conn:
        conn.execute(
            text(
                "TRUNCATE TABLE "
                "monthly_signoffs, incident_reports, "
                "action_requests, investigations, "
                "jobs, case_feedback, case_comments, case_events, simulator_runs, "
                "cases, simulator_scenarios, security_events, "
                "audit_logs, refresh_sessions, user_recovery_codes, "
                "client_action_policies, users, clients "
                "RESTART IDENTITY CASCADE"
            )
        )
        conn.execute(text("ALTER SEQUENCE case_number_seq RESTART WITH 1"))
    yield
    rate_limiter.reset()


@pytest.fixture
def client() -> TestClient:
    return TestClient(app)


@pytest.fixture
def seed_two_clients_and_users(owner_engine: Engine) -> dict:
    password = "StrongTestPassword123!"
    with Session(owner_engine) as db:
        client_a = Client(
            name="Alpha GmbH",
            slug="alpha-gmbh",
            industry="Manufacturing",
            country="DE",
            protected_user_count=120,
        )
        client_b = Client(
            name="Beta Logistics GmbH",
            slug="beta-logistics",
            industry="Logistics",
            country="DE",
            protected_user_count=85,
        )
        db.add_all([client_a, client_b])
        db.flush()

        for c in (client_a, client_b):
            for action_type in (
                "end_sessions",
                "block_signin",
                "disable_mail_rule",
                "isolate_device",
            ):
                db.add(
                    ClientActionPolicy(
                        client_id=c.id,
                        action_type=action_type,
                        mode="needs_approval",
                    )
                )

        msp_admin = User(
            email="admin@nightshift.example",
            full_name="MSP Admin",
            password_hash=hash_password(password),
            role="msp_admin",
            client_id=None,
            mfa_enabled=False,
        )
        msp_tech = User(
            email="tech@nightshift.example",
            full_name="MSP Tech",
            password_hash=hash_password(password),
            role="msp_technician",
            client_id=None,
            mfa_enabled=False,
        )
        alpha_lead = User(
            email="lead@alpha.example",
            full_name="Alpha IT Lead",
            password_hash=hash_password(password),
            role="client_it_lead",
            client_id=client_a.id,
            mfa_enabled=False,
        )
        alpha_md = User(
            email="md@alpha.example",
            full_name="Alpha MD",
            password_hash=hash_password(password),
            role="client_md",
            client_id=client_a.id,
            mfa_enabled=False,
        )
        beta_lead = User(
            email="lead@beta.example",
            full_name="Beta IT Lead",
            password_hash=hash_password(password),
            role="client_it_lead",
            client_id=client_b.id,
            mfa_enabled=False,
        )
        db.add_all([msp_admin, msp_tech, alpha_lead, alpha_md, beta_lead])
        db.commit()

        return {
            "password": password,
            "client_a_id": client_a.id,
            "client_b_id": client_b.id,
            "msp_admin_id": msp_admin.id,
            "msp_tech_id": msp_tech.id,
            "alpha_lead_id": alpha_lead.id,
            "alpha_md_id": alpha_md.id,
            "beta_lead_id": beta_lead.id,
        }


def login_and_get_tokens(client: TestClient, email: str, password: str) -> dict:
    resp = client.post("/api/v1/auth/login", json={"email": email, "password": password})
    assert resp.status_code == 200, resp.text
    return resp.json()
