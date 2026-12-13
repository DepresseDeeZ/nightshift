from uuid import UUID

from fastapi import APIRouter, Depends, Query, Request, status
from sqlalchemy.orm import Session

from app.core.deps import (
    AuthenticatedUser,
    get_current_user,
    get_request_ip,
    get_scoped_db,
    require_roles,
)
from app.db.models import SecurityEvent
from app.interfaces.event_store import PostgresEventStore
from app.modules.ingestion.schemas import IngestRequest, IngestResponse, SecurityEventOut
from app.modules.ingestion.service import ingest_events

router = APIRouter(prefix="/events", tags=["ingestion"])
_event_store = PostgresEventStore()


@router.post("/ingest", response_model=IngestResponse, status_code=status.HTTP_201_CREATED)
def ingest_event_batch(
    payload: IngestRequest,
    request: Request,
    user: AuthenticatedUser = Depends(require_roles("msp_admin", "msp_technician")),
    db: Session = Depends(get_scoped_db),
) -> IngestResponse:
    return ingest_events(
        db,
        raw_events=payload.events,
        actor_user_id=user.id,
        actor_email=user.email,
        actor_role=user.role,
        ip_address=get_request_ip(request),
    )


@router.get("", response_model=list[SecurityEventOut])
def list_events(
    client_id: UUID | None = Query(default=None),
    event_type: str | None = Query(default=None),
    actor_email: str | None = Query(default=None),
    device_id: str | None = Query(default=None),
    limit: int = Query(default=100, ge=1, le=500),
    _user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_scoped_db),
) -> list[SecurityEvent]:
    return _event_store.query_events(
        db,
        client_id=client_id,
        event_type=event_type,
        actor_email=actor_email,
        device_id=device_id,
        limit=limit,
    )
