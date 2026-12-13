import pyotp
from fastapi.testclient import TestClient
from sqlalchemy import select, text
from sqlalchemy.engine import Engine
from sqlalchemy.orm import Session

from app.core.rate_limit import rate_limiter
from app.db.models import User
from tests.conftest import login_and_get_tokens


def test_argon2id_password_hashing_and_login_audit(
    client: TestClient,
    owner_engine: Engine,
    seed_two_clients_and_users: dict,
) -> None:
    password = seed_two_clients_and_users["password"]
    with Session(owner_engine) as db:
        user = db.scalar(select(User).where(User.email == "admin@nightshift.example"))
        assert user is not None
        assert user.password_hash.startswith("$argon2id$")

    # Failed login
    bad_resp = client.post(
        "/api/v1/auth/login",
        json={"email": "admin@nightshift.example", "password": "wrong-password-123"},
    )
    assert bad_resp.status_code == 401

    # Successful login
    tokens = login_and_get_tokens(client, "admin@nightshift.example", password)
    assert tokens["mfa_required"] is False
    assert tokens["access_token"]
    assert tokens["refresh_token"]

    # Audit logs recorded both failed and successful login
    with owner_engine.connect() as conn:
        actions = [
            row[0]
            for row in conn.execute(
                text("SELECT action FROM audit_logs ORDER BY created_at ASC")
            ).all()
        ]
    assert "auth.login.failed" in actions
    assert "auth.login.success" in actions


def test_totp_mfa_enrollment_verify_and_recovery_code(
    client: TestClient,
    seed_two_clients_and_users: dict,
) -> None:
    password = seed_two_clients_and_users["password"]
    tokens = login_and_get_tokens(client, "lead@alpha.example", password)
    headers = {"Authorization": f"Bearer {tokens['access_token']}"}

    setup_resp = client.post("/api/v1/auth/mfa/setup", headers=headers)
    assert setup_resp.status_code == 200
    secret = setup_resp.json()["secret"]
    assert "otpauth://totp/" in setup_resp.json()["otpauth_uri"]

    # Invalid code rejected on confirm
    bad_confirm = client.post(
        "/api/v1/auth/mfa/confirm",
        headers=headers,
        json={"code": "000000"},
    )
    assert bad_confirm.status_code == 400

    # Valid TOTP confirms MFA and returns 8 recovery codes
    totp = pyotp.TOTP(secret)
    confirm_resp = client.post(
        "/api/v1/auth/mfa/confirm",
        headers=headers,
        json={"code": totp.now()},
    )
    assert confirm_resp.status_code == 200
    recovery_codes = confirm_resp.json()["recovery_codes"]
    assert len(recovery_codes) == 8

    # Subsequent login requires MFA challenge
    login_resp = client.post(
        "/api/v1/auth/login",
        json={"email": "lead@alpha.example", "password": password},
    )
    assert login_resp.status_code == 200
    body = login_resp.json()
    assert body["mfa_required"] is True
    assert body["mfa_token"]
    assert body["access_token"] is None

    # Invalid TOTP rejected
    bad_verify = client.post(
        "/api/v1/auth/mfa/verify",
        json={"mfa_token": body["mfa_token"], "code": "999999"},
    )
    assert bad_verify.status_code == 401

    # Valid TOTP succeeds
    good_verify = client.post(
        "/api/v1/auth/mfa/verify",
        json={"mfa_token": body["mfa_token"], "code": totp.now()},
    )
    assert good_verify.status_code == 200
    assert good_verify.json()["access_token"]

    # Single-use recovery code works once, then is rejected
    login_again = client.post(
        "/api/v1/auth/login",
        json={"email": "lead@alpha.example", "password": password},
    ).json()
    rc_ok = client.post(
        "/api/v1/auth/mfa/verify",
        json={"mfa_token": login_again["mfa_token"], "code": recovery_codes[0]},
    )
    assert rc_ok.status_code == 200

    login_third = client.post(
        "/api/v1/auth/login",
        json={"email": "lead@alpha.example", "password": password},
    ).json()
    rc_reuse = client.post(
        "/api/v1/auth/mfa/verify",
        json={"mfa_token": login_third["mfa_token"], "code": recovery_codes[0]},
    )
    assert rc_reuse.status_code == 401


def test_refresh_rotation_logout_and_reuse_detection(
    client: TestClient,
    seed_two_clients_and_users: dict,
) -> None:
    password = seed_two_clients_and_users["password"]
    tokens = login_and_get_tokens(client, "tech@nightshift.example", password)
    old_refresh = tokens["refresh_token"]

    # Rotate refresh token
    rot_resp = client.post("/api/v1/auth/refresh", json={"refresh_token": old_refresh})
    assert rot_resp.status_code == 200
    new_refresh = rot_resp.json()["refresh_token"]
    assert new_refresh != old_refresh

    # Reusing the old revoked refresh token fails AND invalidates the new session too
    reuse_resp = client.post("/api/v1/auth/refresh", json={"refresh_token": old_refresh})
    assert reuse_resp.status_code == 401

    invalidated_resp = client.post("/api/v1/auth/refresh", json={"refresh_token": new_refresh})
    assert invalidated_resp.status_code == 401

    # Fresh login + explicit logout revokes refresh token
    fresh = login_and_get_tokens(client, "tech@nightshift.example", password)
    logout_resp = client.post(
        "/api/v1/auth/logout",
        headers={"Authorization": f"Bearer {fresh['access_token']}"},
        json={"refresh_token": fresh["refresh_token"]},
    )
    assert logout_resp.status_code == 204
    after_logout = client.post(
        "/api/v1/auth/refresh",
        json={"refresh_token": fresh["refresh_token"]},
    )
    assert after_logout.status_code == 401


def test_auth_rate_limiter_enforces_429(
    client: TestClient,
    seed_two_clients_and_users: dict,
) -> None:
    rate_limiter.reset()
    for _ in range(10):
        resp = client.post(
            "/api/v1/auth/login",
            json={"email": "admin@nightshift.example", "password": "wrong-password"},
        )
        assert resp.status_code == 401

    blocked = client.post(
        "/api/v1/auth/login",
        json={"email": "admin@nightshift.example", "password": "wrong-password"},
    )
    assert blocked.status_code == 429
    assert "Retry-After" in blocked.headers
