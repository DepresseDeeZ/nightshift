from datetime import UTC, datetime, timedelta
from uuid import UUID

import jwt
from fastapi import HTTPException, status
from sqlalchemy import select, text
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.rls import RLSContext, apply_rls_context
from app.core.security import (
    build_totp_uri,
    create_access_token,
    create_mfa_token,
    decode_token,
    decrypt_totp_secret,
    encrypt_totp_secret,
    generate_recovery_codes,
    generate_refresh_token,
    generate_totp_secret,
    hash_recovery_code,
    hash_refresh_token,
    verify_dummy_password,
    verify_password,
    verify_recovery_code,
    verify_totp_code,
)
from app.db.models import RefreshSession, User, UserRecoveryCode
from app.modules.audit.service import write_audit_log
from app.modules.auth.schemas import (
    LoginResponse,
    MfaConfirmResponse,
    MfaSetupResponse,
    UserProfileOut,
)


def _issue_session_tokens(db: Session, user_row: dict) -> tuple[str, str]:
    settings = get_settings()
    access_token = create_access_token(
        user_id=user_row["id"],
        email=user_row["email"],
        role=user_row["role"],
        client_id=user_row["client_id"],
    )
    raw_refresh = generate_refresh_token()
    session_record = RefreshSession(
        user_id=user_row["id"],
        token_hash=hash_refresh_token(raw_refresh),
        expires_at=datetime.now(UTC) + timedelta(days=settings.refresh_token_expire_days),
    )
    db.add(session_record)
    return access_token, raw_refresh


def _to_profile(user_row: dict) -> UserProfileOut:
    return UserProfileOut(
        id=user_row["id"],
        email=user_row["email"],
        full_name=user_row["full_name"],
        role=user_row["role"],
        client_id=user_row["client_id"],
        mfa_enabled=user_row["mfa_enabled"],
    )


def authenticate_user(
    db: Session, *, email: str, password: str, ip_address: str | None
) -> LoginResponse:
    row = (
        db.execute(
            text(
                "SELECT id, email, full_name, password_hash, role, client_id, "
                "mfa_enabled, totp_secret_encrypted, is_active "
                "FROM fn_lookup_user_by_email(:email)"
            ),
            {"email": email},
        )
        .mappings()
        .first()
    )

    if row is None or not row["is_active"]:
        verify_dummy_password(password)
        write_audit_log(
            db,
            actor_user_id=row["id"] if row else None,
            actor_email=email,
            actor_role=row["role"] if row else None,
            client_id=row["client_id"] if row else None,
            action="auth.login.failed",
            target_type="user",
            target_id=str(row["id"]) if row else email,
            outcome="failure",
            ip_address=ip_address,
            details={"reason": "invalid_credentials_or_inactive"},
        )
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password",
        )

    if not verify_password(password, row["password_hash"]):
        write_audit_log(
            db,
            actor_user_id=row["id"],
            actor_email=row["email"],
            actor_role=row["role"],
            client_id=row["client_id"],
            action="auth.login.failed",
            target_type="user",
            target_id=str(row["id"]),
            outcome="failure",
            ip_address=ip_address,
            details={"reason": "invalid_password"},
        )
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password",
        )

    apply_rls_context(
        db,
        RLSContext(
            role=row["role"],
            user_id=str(row["id"]),
            client_id=str(row["client_id"]) if row["client_id"] else None,
            msp_scope="single",
        ),
    )

    if row["mfa_enabled"]:
        mfa_token = create_mfa_token(row["id"], row["email"])
        write_audit_log(
            db,
            actor_user_id=row["id"],
            actor_email=row["email"],
            actor_role=row["role"],
            client_id=row["client_id"],
            action="auth.login.mfa_challenge",
            target_type="user",
            target_id=str(row["id"]),
            outcome="success",
            ip_address=ip_address,
        )
        return LoginResponse(mfa_required=True, mfa_token=mfa_token)

    access_token, refresh_token = _issue_session_tokens(db, dict(row))
    write_audit_log(
        db,
        actor_user_id=row["id"],
        actor_email=row["email"],
        actor_role=row["role"],
        client_id=row["client_id"],
        action="auth.login.success",
        target_type="user",
        target_id=str(row["id"]),
        outcome="success",
        ip_address=ip_address,
    )
    return LoginResponse(
        mfa_required=False,
        access_token=access_token,
        refresh_token=refresh_token,
        user=_to_profile(dict(row)),
    )


def verify_mfa_and_login(
    db: Session, *, mfa_token: str, code: str, ip_address: str | None
) -> LoginResponse:
    try:
        payload = decode_token(mfa_token, expected_scope="mfa_pending")
        user_id = UUID(payload["sub"])
    except (jwt.PyJWTError, KeyError, ValueError) as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired MFA token",
        ) from exc

    row = (
        db.execute(
            text(
                "SELECT id, email, full_name, password_hash, role, client_id, "
                "mfa_enabled, totp_secret_encrypted, is_active "
                "FROM fn_lookup_user_by_id(CAST(:uid AS uuid))"
            ),
            {"uid": str(user_id)},
        )
        .mappings()
        .first()
    )
    if row is None or not row["is_active"] or not row["mfa_enabled"]:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="MFA verification unavailable for this account",
        )

    apply_rls_context(
        db,
        RLSContext(
            role=row["role"],
            user_id=str(row["id"]),
            client_id=str(row["client_id"]) if row["client_id"] else None,
            msp_scope="single",
        ),
    )

    verified = False
    method = "totp"
    if row["totp_secret_encrypted"]:
        secret = decrypt_totp_secret(row["totp_secret_encrypted"])
        verified = verify_totp_code(secret, code)

    if not verified:
        recovery_rows = list(
            db.scalars(
                select(UserRecoveryCode).where(
                    UserRecoveryCode.user_id == row["id"],
                    UserRecoveryCode.used_at.is_(None),
                )
            ).all()
        )
        for rc in recovery_rows:
            if verify_recovery_code(code, rc.code_hash):
                rc.used_at = datetime.now(UTC)
                verified = True
                method = "recovery_code"
                break

    if not verified:
        write_audit_log(
            db,
            actor_user_id=row["id"],
            actor_email=row["email"],
            actor_role=row["role"],
            client_id=row["client_id"],
            action="auth.mfa.failed",
            target_type="user",
            target_id=str(row["id"]),
            outcome="failure",
            ip_address=ip_address,
        )
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid MFA or recovery code",
        )

    access_token, refresh_token = _issue_session_tokens(db, dict(row))
    write_audit_log(
        db,
        actor_user_id=row["id"],
        actor_email=row["email"],
        actor_role=row["role"],
        client_id=row["client_id"],
        action="auth.mfa.success",
        target_type="user",
        target_id=str(row["id"]),
        outcome="success",
        ip_address=ip_address,
        details={"method": method},
    )
    return LoginResponse(
        mfa_required=False,
        access_token=access_token,
        refresh_token=refresh_token,
        user=_to_profile(dict(row)),
    )


def setup_mfa_for_user(db: Session, *, user_id: UUID, email: str) -> MfaSetupResponse:
    user = db.get(User, user_id)
    if user is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")
    secret = generate_totp_secret()
    user.totp_secret_encrypted = encrypt_totp_secret(secret)
    user.mfa_enabled = False
    return MfaSetupResponse(secret=secret, otpauth_uri=build_totp_uri(secret, email))


def confirm_mfa_for_user(
    db: Session, *, user_id: UUID, code: str, ip_address: str | None
) -> MfaConfirmResponse:
    user = db.get(User, user_id)
    if user is None or not user.totp_secret_encrypted:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="MFA setup must be initiated before confirmation",
        )
    secret = decrypt_totp_secret(user.totp_secret_encrypted)
    if not verify_totp_code(secret, code):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid TOTP verification code",
        )

    user.mfa_enabled = True
    # Remove any prior recovery codes for this user and issue 8 fresh codes
    existing = list(
        db.scalars(select(UserRecoveryCode).where(UserRecoveryCode.user_id == user.id)).all()
    )
    for item in existing:
        db.delete(item)

    raw_codes = generate_recovery_codes(8)
    for raw_code in raw_codes:
        db.add(UserRecoveryCode(user_id=user.id, code_hash=hash_recovery_code(raw_code)))

    write_audit_log(
        db,
        actor_user_id=user.id,
        actor_email=user.email,
        actor_role=user.role,
        client_id=user.client_id,
        action="auth.mfa.enabled",
        target_type="user",
        target_id=str(user.id),
        outcome="success",
        ip_address=ip_address,
    )
    return MfaConfirmResponse(mfa_enabled=True, recovery_codes=raw_codes)


def refresh_session_tokens(
    db: Session, *, raw_refresh_token: str, ip_address: str | None
) -> LoginResponse:
    token_hash = hash_refresh_token(raw_refresh_token)
    sess = (
        db.execute(
            text(
                "SELECT id, user_id, expires_at, revoked_at "
                "FROM fn_lookup_refresh_session(:th)"
            ),
            {"th": token_hash},
        )
        .mappings()
        .first()
    )
    if sess is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid refresh token",
        )

    user_row = (
        db.execute(
            text(
                "SELECT id, email, full_name, password_hash, role, client_id, "
                "mfa_enabled, totp_secret_encrypted, is_active "
                "FROM fn_lookup_user_by_id(CAST(:uid AS uuid))"
            ),
            {"uid": str(sess["user_id"])},
        )
        .mappings()
        .first()
    )
    if user_row is None or not user_row["is_active"]:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="User account is inactive",
        )

    apply_rls_context(
        db,
        RLSContext(
            role=user_row["role"],
            user_id=str(user_row["id"]),
            client_id=str(user_row["client_id"]) if user_row["client_id"] else None,
            msp_scope="single",
        ),
    )

    if sess["revoked_at"] is not None:
        # Refresh token reuse detected -> revoke all active sessions for this user
        active_sessions = list(
            db.scalars(
                select(RefreshSession).where(
                    RefreshSession.user_id == user_row["id"],
                    RefreshSession.revoked_at.is_(None),
                )
            ).all()
        )
        now = datetime.now(UTC)
        for item in active_sessions:
            item.revoked_at = now
        write_audit_log(
            db,
            actor_user_id=user_row["id"],
            actor_email=user_row["email"],
            actor_role=user_row["role"],
            client_id=user_row["client_id"],
            action="auth.refresh.reuse_detected",
            target_type="user",
            target_id=str(user_row["id"]),
            outcome="failure",
            ip_address=ip_address,
        )
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Refresh token was already revoked; all sessions invalidated",
        )

    if sess["expires_at"] <= datetime.now(UTC):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Refresh token expired",
        )

    db.execute(
        text("SELECT fn_revoke_refresh_session(CAST(:sid AS uuid))"),
        {"sid": str(sess["id"])},
    )
    access_token, new_refresh = _issue_session_tokens(db, dict(user_row))
    write_audit_log(
        db,
        actor_user_id=user_row["id"],
        actor_email=user_row["email"],
        actor_role=user_row["role"],
        client_id=user_row["client_id"],
        action="auth.refresh.success",
        target_type="user",
        target_id=str(user_row["id"]),
        outcome="success",
        ip_address=ip_address,
    )
    return LoginResponse(
        mfa_required=False,
        access_token=access_token,
        refresh_token=new_refresh,
        user=_to_profile(dict(user_row)),
    )


def logout_session(
    db: Session,
    *,
    raw_refresh_token: str,
    user_id: UUID,
    email: str,
    role: str,
    client_id: UUID | None,
    ip_address: str | None,
) -> None:
    token_hash = hash_refresh_token(raw_refresh_token)
    sess = (
        db.execute(
            text(
                "SELECT id, user_id, expires_at, revoked_at "
                "FROM fn_lookup_refresh_session(:th)"
            ),
            {"th": token_hash},
        )
        .mappings()
        .first()
    )
    if sess is not None and sess["user_id"] == user_id:
        db.execute(
        text("SELECT fn_revoke_refresh_session(CAST(:sid AS uuid))"),
        {"sid": str(sess["id"])},
    )

    write_audit_log(
        db,
        actor_user_id=user_id,
        actor_email=email,
        actor_role=role,
        client_id=client_id,
        action="auth.logout",
        target_type="user",
        target_id=str(user_id),
        outcome="success",
        ip_address=ip_address,
    )
