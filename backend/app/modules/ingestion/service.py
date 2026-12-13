from collections import defaultdict
from uuid import UUID

from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from app.db.models import Client
from app.interfaces.event_store import PostgresEventStore
from app.modules.audit.service import write_audit_log
from app.modules.correlation.engine import correlate_events_for_client
from app.modules.ingestion.ocsf import RawEventIn, normalize_to_ocsf
from app.modules.ingestion.schemas import IngestResponse

_event_store = PostgresEventStore()


def ingest_events(
    db: Session,
    *,
    raw_events: list[RawEventIn],
    actor_user_id: UUID | None,
    actor_email: str | None,
    actor_role: str | None,
    ip_address: str | None,
) -> IngestResponse:
    by_client: dict[UUID, list[RawEventIn]] = defaultdict(list)
    for ev in raw_events:
        by_client[ev.client_id].append(ev)

    all_inserted_ids: list[UUID] = []
    all_case_ids: list[UUID] = []
    total_duplicates = 0

    for client_id, client_raw_events in by_client.items():
        if db.get(Client, client_id) is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Client {client_id} does not exist",
            )
        records = [normalize_to_ocsf(ev) for ev in client_raw_events]
        result = _event_store.ingest_batch(db, records)
        total_duplicates += result.duplicate_count
        all_inserted_ids.extend(ev.id for ev in result.inserted_events)

        cases = correlate_events_for_client(
            db, client_id=client_id, events=result.inserted_events
        )
        all_case_ids.extend(c.id for c in cases)

        if result.inserted_events:
            write_audit_log(
                db,
                actor_user_id=actor_user_id,
                actor_email=actor_email,
                actor_role=actor_role,
                client_id=client_id,
                action="events.ingested",
                target_type="security_event",
                target_id=str(result.inserted_events[0].id),
                ip_address=ip_address,
                details={
                    "ingested_count": len(result.inserted_events),
                    "duplicate_count": result.duplicate_count,
                    "case_ids": [str(c.id) for c in cases],
                },
            )

    return IngestResponse(
        ingested_count=len(all_inserted_ids),
        duplicate_count=total_duplicates,
        event_ids=all_inserted_ids,
        case_ids=all_case_ids,
    )
