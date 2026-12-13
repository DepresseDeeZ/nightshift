from uuid import UUID

from fastapi import APIRouter, Depends, Request, Response, status
from sqlalchemy.orm import Session

from app.core.deps import AuthenticatedUser, get_request_ip, get_scoped_db, require_roles
from app.modules.connectors.schemas import (
    ConnectorCreate,
    ConnectorOut,
    ConnectorSyncRequest,
    ConnectorSyncResult,
    ConnectorTestResult,
    ConnectorUpdate,
)
from app.modules.connectors.service import (
    create_connector,
    delete_connector,
    list_connectors,
    sync_connector,
    test_connector,
    update_connector,
)

router = APIRouter(prefix="/connectors", tags=["connectors"])


@router.get("", response_model=list[ConnectorOut])
def get_connectors(
    _user: AuthenticatedUser = Depends(require_roles("msp_admin", "msp_technician")),
    db: Session = Depends(get_scoped_db),
) -> list[ConnectorOut]:
    return list_connectors(db)


@router.post("", response_model=ConnectorOut, status_code=status.HTTP_201_CREATED)
def post_connector(
    payload: ConnectorCreate,
    request: Request,
    user: AuthenticatedUser = Depends(require_roles("msp_admin")),
    db: Session = Depends(get_scoped_db),
) -> ConnectorOut:
    return create_connector(
        db,
        payload=payload,
        actor_user_id=user.id,
        actor_email=user.email,
        actor_role=user.role,
        ip_address=get_request_ip(request),
    )


@router.patch("/{connector_id}", response_model=ConnectorOut)
def patch_connector(
    connector_id: UUID,
    payload: ConnectorUpdate,
    request: Request,
    user: AuthenticatedUser = Depends(require_roles("msp_admin")),
    db: Session = Depends(get_scoped_db),
) -> ConnectorOut:
    return update_connector(
        db,
        connector_id=connector_id,
        payload=payload,
        actor_user_id=user.id,
        actor_email=user.email,
        actor_role=user.role,
        ip_address=get_request_ip(request),
    )


@router.delete("/{connector_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_connector(
    connector_id: UUID,
    request: Request,
    user: AuthenticatedUser = Depends(require_roles("msp_admin")),
    db: Session = Depends(get_scoped_db),
) -> Response:
    delete_connector(
        db,
        connector_id=connector_id,
        actor_user_id=user.id,
        actor_email=user.email,
        actor_role=user.role,
        ip_address=get_request_ip(request),
    )
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/{connector_id}/test", response_model=ConnectorTestResult)
def post_test_connector(
    connector_id: UUID,
    request: Request,
    user: AuthenticatedUser = Depends(require_roles("msp_admin", "msp_technician")),
    db: Session = Depends(get_scoped_db),
) -> ConnectorTestResult:
    return test_connector(
        db,
        connector_id=connector_id,
        actor_user_id=user.id,
        actor_email=user.email,
        actor_role=user.role,
        ip_address=get_request_ip(request),
    )


@router.post("/{connector_id}/sync", response_model=ConnectorSyncResult)
def post_sync_connector(
    connector_id: UUID,
    request: Request,
    payload: ConnectorSyncRequest = ConnectorSyncRequest(),
    user: AuthenticatedUser = Depends(require_roles("msp_admin", "msp_technician")),
    db: Session = Depends(get_scoped_db),
) -> ConnectorSyncResult:
    return sync_connector(
        db,
        connector_id=connector_id,
        auto_investigate=payload.auto_investigate,
        actor_user_id=user.id,
        actor_email=user.email,
        actor_role=user.role,
        ip_address=get_request_ip(request),
    )
