import os
import secrets

from sqlalchemy import text

from app.db.session import get_owner_engine


def bootstrap_neon_rls() -> None:
    engine = get_owner_engine()
    app_password = os.environ.get("NIGHTSHIFT_APP_DB_PASSWORD") or secrets.token_urlsafe(24)

    with engine.begin() as conn:
        db_name = conn.execute(text("SELECT current_database()")).scalar_one()
        exists = conn.execute(
            text("SELECT 1 FROM pg_roles WHERE rolname = 'nightshift_app'")
        ).scalar()

        escaped_pw = app_password.replace("'", "''")
        if not exists:
            conn.execute(
                text(f"CREATE ROLE nightshift_app LOGIN PASSWORD '{escaped_pw}' NOBYPASSRLS")
            )
            print("ROLE_CREATED: nightshift_app (NOBYPASSRLS)")
        else:
            if os.environ.get("NIGHTSHIFT_APP_DB_PASSWORD"):
                conn.execute(
                    text(f"ALTER ROLE nightshift_app WITH PASSWORD '{escaped_pw}' NOBYPASSRLS")
                )
            print("ROLE_READY: nightshift_app (existing)")

        conn.execute(text(f'GRANT CONNECT ON DATABASE "{db_name}" TO nightshift_app'))
        conn.execute(text("GRANT USAGE ON SCHEMA public TO nightshift_app"))
        conn.execute(
            text(
                "ALTER DEFAULT PRIVILEGES IN SCHEMA public "
                "GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO nightshift_app"
            )
        )
        conn.execute(
            text(
                "ALTER DEFAULT PRIVILEGES IN SCHEMA public "
                "GRANT USAGE, SELECT ON SEQUENCES TO nightshift_app"
            )
        )
        print(f"GRANTS_READY: {db_name}")


if __name__ == "__main__":
    bootstrap_neon_rls()
