from fastapi import APIRouter, Depends, Request, status
from sqlalchemy.orm import Session

from app.core.deps import (
    AuthenticatedUser,
    get_current_user,
    get_raw_db,
    get_request_ip,
    get_scoped_db,
)
from app.core.rate_limit import rate_limit_auth
from app.db.models import User
from app.modules.auth.schemas import (
    LoginRequest,
    LoginResponse,
    LogoutRequest,
    MfaConfirmRequest,
    MfaConfirmResponse,
    MfaSetupResponse,
    MfaVerifyRequest,
    RefreshRequest,
    UserProfileOut,
)
from app.modules.auth.service import (
    authenticate_user,
    confirm_mfa_for_user,
    logout_session,
    refresh_session_tokens,
    setup_mfa_for_user,
    verify_mfa_and_login,
)

router = APIRouter(prefix="/auth", tags=["auth"])


@router.post("/login", response_model=LoginResponse, dependencies=[Depends(rate_limit_auth)])
def login(
    payload: LoginRequest,
    request: Request,
    db: Session = Depends(get_raw_db),
) -> LoginResponse:
    return authenticate_user(
        db,
        email=payload.email,
        password=payload.password,
        ip_address=get_request_ip(request),
    )


@router.post("/mfa/verify", response_model=LoginResponse, dependencies=[Depends(rate_limit_auth)])
def mfa_verify(
    payload: MfaVerifyRequest,
    request: Request,
    db: Session = Depends(get_raw_db),
) -> LoginResponse:
    return verify_mfa_and_login(
        db,
        mfa_token=payload.mfa_token,
        code=payload.code,
        ip_address=get_request_ip(request),
    )


@router.post("/mfa/setup", response_model=MfaSetupResponse)
def mfa_setup(
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_scoped_db),
) -> MfaSetupResponse:
    return setup_mfa_for_user(db, user_id=user.id, email=user.email)


@router.post("/mfa/confirm", response_model=MfaConfirmResponse)
def mfa_confirm(
    payload: MfaConfirmRequest,
    request: Request,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_scoped_db),
) -> MfaConfirmResponse:
    return confirm_mfa_for_user(
        db,
        user_id=user.id,
        code=payload.code,
        ip_address=get_request_ip(request),
    )


@router.post("/refresh", response_model=LoginResponse, dependencies=[Depends(rate_limit_auth)])
def refresh(
    payload: RefreshRequest,
    request: Request,
    db: Session = Depends(get_raw_db),
) -> LoginResponse:
    return refresh_session_tokens(
        db,
        raw_refresh_token=payload.refresh_token,
        ip_address=get_request_ip(request),
    )


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
def logout(
    payload: LogoutRequest,
    request: Request,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_scoped_db),
) -> None:
    logout_session(
        db,
        raw_refresh_token=payload.refresh_token,
        user_id=user.id,
        email=user.email,
        role=user.role,
        client_id=user.client_id,
        ip_address=get_request_ip(request),
    )


@router.get("/me", response_model=UserProfileOut)
def me(
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_scoped_db),
) -> UserProfileOut:
    db_user = db.get(User, user.id)
    return UserProfileOut(
        id=user.id,
        email=user.email,
        full_name=user.full_name,
        role=user.role,
        client_id=user.client_id,
        mfa_enabled=bool(db_user.mfa_enabled) if db_user else False,
    )
