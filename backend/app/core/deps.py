from collections.abc import Generator
from dataclasses import dataclass
from uuid import UUID

import jwt
from fastapi import Depends, HTTPException, Request, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.core.rls import MSP_ROLES, RLSContext, apply_rls_context
from app.core.security import decode_token
from app.db.session import get_session_factory

bearer_scheme = HTTPBearer(auto_error=False)


@dataclass(frozen=True)
class AuthenticatedUser:
    id: UUID
    email: str
    full_name: str
    role: str
    client_id: UUID | None


def get_request_ip(request: Request) -> str | None:
    forwarded = request.headers.get("X-Forwarded-For")
    if forwarded:
        return forwarded.split(",")[0].strip()
    return request.client.host if request.client else None


def get_raw_db() -> Generator[Session, None, None]:
    session = get_session_factory()()
    try:
        yield session
        session.commit()
    except Exception:
        session.rollback()
        raise
    finally:
        session.close()


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: Session = Depends(get_raw_db),
) -> AuthenticatedUser:
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing or invalid authorization token",
        )
    try:
        payload = decode_token(credentials.credentials, expected_scope="access")
        user_id = UUID(payload["sub"])
    except (jwt.PyJWTError, KeyError, ValueError) as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired access token",
        ) from exc

    row = (
        db.execute(
            text(
                "SELECT id, email, full_name, role, client_id, is_active "
                "FROM fn_lookup_user_by_id(CAST(:uid AS uuid))"
            ),
            {"uid": str(user_id)},
        )
        .mappings()
        .first()
    )
    if row is None or not row["is_active"]:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="User account is inactive or does not exist",
        )

    return AuthenticatedUser(
        id=row["id"],
        email=row["email"],
        full_name=row["full_name"],
        role=row["role"],
        client_id=row["client_id"],
    )


def require_roles(*allowed_roles: str):
    def _checker(user: AuthenticatedUser = Depends(get_current_user)) -> AuthenticatedUser:
        if user.role not in allowed_roles:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Insufficient permissions for this action",
            )
        return user

    return _checker


def get_scoped_db(
    user: AuthenticatedUser = Depends(get_current_user),
) -> Generator[Session, None, None]:
    session = get_session_factory()()
    try:
        if user.role in MSP_ROLES:
            ctx = RLSContext(
                role=user.role,
                user_id=str(user.id),
                client_id=None,
                msp_scope="all",
            )
        else:
            ctx = RLSContext(
                role=user.role,
                user_id=str(user.id),
                client_id=str(user.client_id),
                msp_scope="single",
            )
        apply_rls_context(session, ctx)
        yield session
        session.commit()
    except Exception:
        session.rollback()
        raise
    finally:
        session.close()
