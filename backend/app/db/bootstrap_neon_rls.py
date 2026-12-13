import argparse
import os
import secrets
from pathlib import Path
from urllib.parse import quote, urlsplit, urlunsplit

from sqlalchemy import text

from app.core.config import get_settings, normalize_pg_url
from app.db.session import get_owner_engine


def build_role_url(base_url: str, username: str, password: str) -> str:
    normalized = normalize_pg_url(base_url)
    parts = urlsplit(normalized)
    host = parts.hostname or ""
    if ":" in host and not host.startswith("["):
        host = f"[{host}]"
    port_part = f":{parts.port}" if parts.port is not None else ""
    safe_user = quote(username, safe="")
    safe_pw = quote(password, safe="")
    netloc = f"{safe_user}:{safe_pw}@{host}{port_part}"
    return urlunsplit((parts.scheme, netloc, parts.path, parts.query, parts.fragment))


def bootstrap_neon_rls(write_env_path: str | None = None) -> None:
    engine = get_owner_engine()
    explicit_password = os.environ.get("NIGHTSHIFT_APP_DB_PASSWORD")
    app_password = explicit_password or secrets.token_urlsafe(24)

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
            if explicit_password or write_env_path:
                conn.execute(
                    text(
                        f"ALTER ROLE nightshift_app WITH LOGIN PASSWORD '{escaped_pw}' NOBYPASSRLS"
                    )
                )
            print("ROLE_READY: nightshift_app (existing)")

        conn.execute(text(f'GRANT CONNECT ON DATABASE "{db_name}" TO nightshift_app'))
        conn.execute(text("GRANT USAGE ON SCHEMA public TO nightshift_app"))
        conn.execute(
            text(
                "GRANT SELECT, INSERT, UPDATE, DELETE "
                "ON ALL TABLES IN SCHEMA public TO nightshift_app"
            )
        )
        conn.execute(
            text("GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO nightshift_app")
        )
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

    if write_env_path:
        settings = get_settings()
        owner_url = settings.database_owner_url
        app_url = build_role_url(settings.database_url, "nightshift_app", app_password)
        env_content = f"DATABASE_OWNER_URL={owner_url}\nDATABASE_URL={app_url}\n"
        Path(write_env_path).write_text(env_content, encoding="utf-8")
        print(f"ENV_WRITTEN: {write_env_path} (keys: DATABASE_OWNER_URL, DATABASE_URL)")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(
        description="Bootstrap nightshift_app (NOBYPASSRLS) role and grants on Neon."
    )
    parser.add_argument(
        "--write-env",
        default=None,
        help="Optional path to write DATABASE_OWNER_URL and nightshift_app DATABASE_URL.",
    )
    args = parser.parse_args()
    bootstrap_neon_rls(write_env_path=args.write_env)
