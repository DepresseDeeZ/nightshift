from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.rls import RLSContext, apply_rls_context
from app.core.security import encrypt_totp_secret, hash_password
from app.db.models import Case, Client, ClientActionPolicy, User
from app.db.session import get_owner_engine, get_session_factory
from app.modules.ai_agent.service import investigate_case
from app.modules.simulator.service import ensure_scenarios_seeded, run_simulator

DEMO_PASSWORD = "NightShift-Demo-2026!"
DEMO_ADMIN_TOTP_SECRET = "JBSWY3DPEHPK3PXP"
DEMO_TECH_TOTP_SECRET = "JBSWY3DPEHPK3PXQ"

DEMO_CLIENTS = [
    {
        "name": "Mittelbau Werkzeugtechnik GmbH",
        "slug": "mittelbau",
        "industry": "Precision Manufacturing",
        "country": "DE",
        "protected_user_count": 240,
        "nis2_regulated": True,
    },
    {
        "name": "Südwind Logistik GmbH",
        "slug": "suedwind",
        "industry": "Freight & Logistics",
        "country": "DE",
        "protected_user_count": 180,
        "nis2_regulated": True,
    },
    {
        "name": "Klarblick MedTech GmbH",
        "slug": "klarblick",
        "industry": "Medical Devices",
        "country": "AT",
        "protected_user_count": 95,
        "nis2_regulated": True,
    },
]

DEFAULT_ACTION_TYPES = ("end_sessions", "block_signin", "disable_mail_rule", "isolate_device")


def seed_demo_data() -> None:
    engine = get_owner_engine()
    with Session(engine) as db:
        clients_by_slug: dict[str, Client] = {}
        for item in DEMO_CLIENTS:
            client = db.scalar(select(Client).where(Client.slug == item["slug"]))
            if client is None:
                client = Client(**item)
                db.add(client)
                db.flush()
            clients_by_slug[item["slug"]] = client

            for action_type in DEFAULT_ACTION_TYPES:
                existing_policy = db.scalar(
                    select(ClientActionPolicy).where(
                        ClientActionPolicy.client_id == client.id,
                        ClientActionPolicy.action_type == action_type,
                    )
                )
                if existing_policy is None:
                    db.add(
                        ClientActionPolicy(
                            client_id=client.id,
                            action_type=action_type,
                            mode="needs_approval",
                            protected_targets={"vip_roles": ["managing_director", "cfo"]},
                        )
                    )

        demo_users = [
            {
                "email": "admin@nightshift.example",
                "full_name": "Hannah Weber (MSP Admin)",
                "role": "msp_admin",
                "client_id": None,
                "mfa_enabled": True,
                "totp_secret": DEMO_ADMIN_TOTP_SECRET,
            },
            {
                "email": "tech@nightshift.example",
                "full_name": "Lukas Meyer (MSP Technician)",
                "role": "msp_technician",
                "client_id": None,
                "mfa_enabled": True,
                "totp_secret": DEMO_TECH_TOTP_SECRET,
            },
            {
                "email": "it-lead@mittelbau.example",
                "full_name": "Jonas Becker (Mittelbau IT Lead)",
                "role": "client_it_lead",
                "client_id": clients_by_slug["mittelbau"].id,
                "mfa_enabled": False,
                "totp_secret": None,
            },
            {
                "email": "md@mittelbau.example",
                "full_name": "Dr. Sabine Richter (Mittelbau MD)",
                "role": "client_md",
                "client_id": clients_by_slug["mittelbau"].id,
                "mfa_enabled": False,
                "totp_secret": None,
            },
            {
                "email": "it-lead@suedwind.example",
                "full_name": "Katrin Scholz (Südwind IT Lead)",
                "role": "client_it_lead",
                "client_id": clients_by_slug["suedwind"].id,
                "mfa_enabled": False,
                "totp_secret": None,
            },
            {
                "email": "it-lead@klarblick.example",
                "full_name": "Stefan Gruber (Klarblick IT Lead)",
                "role": "client_it_lead",
                "client_id": clients_by_slug["klarblick"].id,
                "mfa_enabled": False,
                "totp_secret": None,
            },
        ]

        for u in demo_users:
            existing = db.scalar(select(User).where(User.email == u["email"]))
            if existing is None:
                db.add(
                    User(
                        email=u["email"],
                        full_name=u["full_name"],
                        password_hash=hash_password(DEMO_PASSWORD),
                        role=u["role"],
                        client_id=u["client_id"],
                        mfa_enabled=u["mfa_enabled"],
                        totp_secret_encrypted=(
                            encrypt_totp_secret(u["totp_secret"]) if u["totp_secret"] else None
                        ),
                    )
                )

        ensure_scenarios_seeded(db)
        db.commit()
        admin_user = db.scalar(select(User).where(User.email == "admin@nightshift.example"))
        admin_id = admin_user.id if admin_user else None

    with Session(engine) as check_db:
        existing_cases = check_db.scalar(select(func.count()).select_from(Case)) or 0

    if existing_cases == 0 and admin_id is not None:
        with get_session_factory()() as app_db:
            apply_rls_context(
                app_db,
                RLSContext(
                    role="msp_admin",
                    user_id=str(admin_id),
                    client_id=None,
                    msp_scope="all",
                ),
            )
            runs = run_simulator(
                app_db,
                scenario_codes=None,
                actor_user_id=admin_id,
                actor_email="admin@nightshift.example",
                actor_role="msp_admin",
                ip_address="127.0.0.1",
            )
            app_db.commit()

            apply_rls_context(
                app_db,
                RLSContext(
                    role="msp_admin",
                    user_id=str(admin_id),
                    client_id=None,
                    msp_scope="all",
                ),
            )
            seen_cases = set()
            for r in runs:
                cid = r["case_id"]
                if cid and cid not in seen_cases:
                    seen_cases.add(cid)
                    investigate_case(
                        app_db,
                        case_id=cid,
                        actor_user_id=admin_id,
                        actor_email="admin@nightshift.example",
                        actor_role="msp_admin",
                        ip_address="127.0.0.1",
                    )
            app_db.commit()

    print("=== NightShift Demo Seed Complete ===")
    print(f"Demo password for all seeded accounts: {DEMO_PASSWORD}")
    print(f"  admin@nightshift.example  (msp_admin, MFA TOTP secret: {DEMO_ADMIN_TOTP_SECRET})")
    print(f"  tech@nightshift.example   (msp_technician, MFA TOTP secret: {DEMO_TECH_TOTP_SECRET})")
    print("  it-lead@mittelbau.example / md@mittelbau.example")
    print("  it-lead@suedwind.example / it-lead@klarblick.example")


if __name__ == "__main__":
    seed_demo_data()
