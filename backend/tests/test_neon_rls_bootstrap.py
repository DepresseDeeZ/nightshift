from app.db.bootstrap_neon_rls import build_role_url


def test_build_role_url_replaces_credentials_for_quoted_neon_pooler() -> None:
    raw = (
        '"postgresql://neondb_owner:oldpass@'
        'ep-cool-pooler.c-2.us-east-1.aws.neon.tech/neondb'
        '?sslmode=require&channel_binding=require"'
    )
    result = build_role_url(raw, "nightshift_app", "new_secret_123")

    assert result.startswith("postgresql+psycopg://nightshift_app:new_secret_123@")
    assert "oldpass" not in result
    assert "neondb_owner" not in result
    assert (
        result
        == "postgresql+psycopg://nightshift_app:new_secret_123@"
        "ep-cool-pooler.c-2.us-east-1.aws.neon.tech/neondb"
        "?sslmode=require&channel_binding=require"
    )


def test_build_role_url_preserves_explicit_port() -> None:
    raw = "postgresql://owner:pw@db.example.com:5432/app?sslmode=require"
    result = build_role_url(raw, "nightshift_app", "p@ss/word")

    assert result == "postgresql+psycopg://nightshift_app:p%40ss%2Fword@db.example.com:5432/app?sslmode=require"
