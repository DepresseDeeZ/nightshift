from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.deps import AuthenticatedUser, get_request_ip, get_scoped_db, require_roles
from app.db.models import Client, ClientActionPolicy
from app.modules.audit.service import write_audit_log
from app.modules.clients.schemas import ClientCreate, ClientOut, PolicyOut, PolicyUpdate

DEFAULT_ACTION_TYPES = ("end_sessions", "block_signin", "disable_mail_rule", "isolate_device")

router = APIRouter(prefix="/clients", tags=["clients"])


@router.get("", response_model=list[ClientOut])
def list_clients(
    _user: AuthenticatedUser = Depends(
        require_roles("msp_admin", "msp_technician", "client_it_lead", "client_md")
    ),
    db: Session = Depends(get_scoped_db),
) -> list[Client]:
    return list(db.scalars(select(Client).order_by(Client.name)).all())


@router.post("", response_model=ClientOut, status_code=status.HTTP_201_CREATED)
def create_client(
    payload: ClientCreate,
    request: Request,
    user: AuthenticatedUser = Depends(require_roles("msp_admin")),
    db: Session = Depends(get_scoped_db),
) -> Client:
    client = Client(
        name=payload.name,
        slug=payload.slug,
        industry=payload.industry,
        country=payload.country.upper(),
        protected_user_count=payload.protected_user_count,
        nis2_regulated=payload.nis2_regulated,
    )
    db.add(client)
    try:
        db.flush()
    except IntegrityError as exc:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A client with this slug already exists",
        ) from exc

    for action_type in DEFAULT_ACTION_TYPES:
        db.add(
            ClientActionPolicy(
                client_id=client.id,
                action_type=action_type,
                mode="needs_approval",
                protected_targets={"vip_roles": ["managing_director", "cfo"]},
                updated_by=user.id,
            )
        )

    write_audit_log(
        db,
        actor_user_id=user.id,
        actor_email=user.email,
        actor_role=user.role,
        client_id=client.id,
        action="client.created",
        target_type="client",
        target_id=str(client.id),
        ip_address=get_request_ip(request),
        details={"slug": client.slug, "name": client.name},
    )
    return client


@router.get("/{client_id}", response_model=ClientOut)
def get_client(
    client_id: UUID,
    _user: AuthenticatedUser = Depends(
        require_roles("msp_admin", "msp_technician", "client_it_lead", "client_md")
    ),
    db: Session = Depends(get_scoped_db),
) -> Client:
    client = db.get(Client, client_id)
    if client is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Client not found")
    return client


@router.get("/{client_id}/policies", response_model=list[PolicyOut])
def list_client_policies(
    client_id: UUID,
    _user: AuthenticatedUser = Depends(
        require_roles("msp_admin", "msp_technician", "client_it_lead", "client_md")
    ),
    db: Session = Depends(get_scoped_db),
) -> list[ClientActionPolicy]:
    client = db.get(Client, client_id)
    if client is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Client not found")
    return list(
        db.scalars(
            select(ClientActionPolicy)
            .where(ClientActionPolicy.client_id == client_id)
            .order_by(ClientActionPolicy.action_type)
        ).all()
    )


@router.patch("/{client_id}/policies/{action_type}", response_model=PolicyOut)
def update_client_policy(
    client_id: UUID,
    action_type: str,
    payload: PolicyUpdate,
    request: Request,
    user: AuthenticatedUser = Depends(require_roles("msp_admin")),
    db: Session = Depends(get_scoped_db),
) -> ClientActionPolicy:
    if action_type not in DEFAULT_ACTION_TYPES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Unsupported action_type: {action_type}",
        )
    policy = db.scalar(
        select(ClientActionPolicy).where(
            ClientActionPolicy.client_id == client_id,
            ClientActionPolicy.action_type == action_type,
        )
    )
    if policy is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Policy not found")

    previous_mode = policy.mode
    policy.mode = payload.mode
    if payload.protected_targets is not None:
        policy.protected_targets = payload.protected_targets
    policy.updated_by = user.id

    write_audit_log(
        db,
        actor_user_id=user.id,
        actor_email=user.email,
        actor_role=user.role,
        client_id=client_id,
        action="policy.updated",
        target_type="client_action_policy",
        target_id=str(policy.id),
        ip_address=get_request_ip(request),
        details={
            "action_type": action_type,
            "previous_mode": previous_mode,
            "new_mode": payload.mode,
        },
    )
    return policy
