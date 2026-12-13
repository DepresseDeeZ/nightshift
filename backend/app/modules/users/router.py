from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.deps import AuthenticatedUser, get_request_ip, get_scoped_db, require_roles
from app.core.security import hash_password
from app.db.models import Client, User
from app.modules.audit.service import write_audit_log
from app.modules.users.schemas import UserCreate, UserOut

router = APIRouter(prefix="/users", tags=["users"])


@router.get("", response_model=list[UserOut])
def list_users(
    _user: AuthenticatedUser = Depends(
        require_roles("msp_admin", "msp_technician", "client_it_lead", "client_md")
    ),
    db: Session = Depends(get_scoped_db),
) -> list[User]:
    return list(db.scalars(select(User).order_by(User.email)).all())


@router.post("", response_model=UserOut, status_code=status.HTTP_201_CREATED)
def create_user(
    payload: UserCreate,
    request: Request,
    actor: AuthenticatedUser = Depends(require_roles("msp_admin")),
    db: Session = Depends(get_scoped_db),
) -> User:
    if payload.client_id is not None and db.get(Client, payload.client_id) is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Target client_id does not exist",
        )

    new_user = User(
        email=payload.email.lower(),
        full_name=payload.full_name,
        password_hash=hash_password(payload.password),
        role=payload.role,
        client_id=payload.client_id,
    )
    db.add(new_user)
    try:
        db.flush()
    except IntegrityError as exc:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A user with this email already exists",
        ) from exc

    write_audit_log(
        db,
        actor_user_id=actor.id,
        actor_email=actor.email,
        actor_role=actor.role,
        client_id=new_user.client_id,
        action="user.created",
        target_type="user",
        target_id=str(new_user.id),
        ip_address=get_request_ip(request),
        details={"role": new_user.role, "email": new_user.email},
    )
    return new_user
