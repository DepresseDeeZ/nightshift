from dataclasses import dataclass
from datetime import datetime
from typing import Any, Protocol
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.orm import Session

from app.db.models import SecurityEvent


@dataclass(frozen=True)
class EventWriteRecord:
    client_id: UUID
    external_event_id: str
    source_provider: str
    ocsf_version: str
    category_uid: int
    class_uid: int
    activity_id: int
    event_type: str
    severity_id: int
    event_time: datetime
    message: str
    actor_email: str | None
    device_id: str | None
    src_ip: str | None
    actor: dict[str, Any]
    device: dict[str, Any]
    resource: dict[str, Any]
    src_endpoint: dict[str, Any]
    raw_data: dict[str, Any]


@dataclass(frozen=True)
class IngestResult:
    inserted_events: list[SecurityEvent]
    duplicate_count: int


class EventStore(Protocol):
    """Repository seam so ClickHouse can replace Postgres event storage later."""

    def ingest_batch(self, db: Session, records: list[EventWriteRecord]) -> IngestResult: ...

    def query_events(
        self,
        db: Session,
        *,
        client_id: UUID | None = None,
        event_type: str | None = None,
        actor_email: str | None = None,
        device_id: str | None = None,
        limit: int = 100,
    ) -> list[SecurityEvent]: ...

    def get_events_by_ids(self, db: Session, event_ids: list[UUID]) -> list[SecurityEvent]: ...


class PostgresEventStore:
    def ingest_batch(self, db: Session, records: list[EventWriteRecord]) -> IngestResult:
        inserted_ids: list[UUID] = []
        duplicates = 0

        for rec in records:
            stmt = (
                pg_insert(SecurityEvent)
                .values(
                    client_id=rec.client_id,
                    external_event_id=rec.external_event_id,
                    source_provider=rec.source_provider,
                    ocsf_version=rec.ocsf_version,
                    category_uid=rec.category_uid,
                    class_uid=rec.class_uid,
                    activity_id=rec.activity_id,
                    event_type=rec.event_type,
                    severity_id=rec.severity_id,
                    event_time=rec.event_time,
                    message=rec.message,
                    actor_email=rec.actor_email,
                    device_id=rec.device_id,
                    src_ip=rec.src_ip,
                    actor=rec.actor,
                    device=rec.device,
                    resource=rec.resource,
                    src_endpoint=rec.src_endpoint,
                    raw_data=rec.raw_data,
                )
                .on_conflict_do_nothing(
                    index_elements=["client_id", "source_provider", "external_event_id"]
                )
                .returning(SecurityEvent.id)
            )
            created_id = db.execute(stmt).scalar_one_or_none()
            if created_id is None:
                duplicates += 1
            else:
                inserted_ids.append(created_id)

        if not inserted_ids:
            return IngestResult(inserted_events=[], duplicate_count=duplicates)

        inserted_events = list(
            db.scalars(
                select(SecurityEvent)
                .where(SecurityEvent.id.in_(inserted_ids))
                .order_by(SecurityEvent.event_time.asc())
            ).all()
        )
        return IngestResult(inserted_events=inserted_events, duplicate_count=duplicates)

    def query_events(
        self,
        db: Session,
        *,
        client_id: UUID | None = None,
        event_type: str | None = None,
        actor_email: str | None = None,
        device_id: str | None = None,
        limit: int = 100,
    ) -> list[SecurityEvent]:
        stmt = select(SecurityEvent).order_by(SecurityEvent.event_time.desc()).limit(limit)
        if client_id is not None:
            stmt = stmt.where(SecurityEvent.client_id == client_id)
        if event_type is not None:
            stmt = stmt.where(SecurityEvent.event_type == event_type)
        if actor_email is not None:
            stmt = stmt.where(SecurityEvent.actor_email == actor_email)
        if device_id is not None:
            stmt = stmt.where(SecurityEvent.device_id == device_id)
        return list(db.scalars(stmt).all())

    def get_events_by_ids(self, db: Session, event_ids: list[UUID]) -> list[SecurityEvent]:
        if not event_ids:
            return []
        return list(
            db.scalars(
                select(SecurityEvent)
                .where(SecurityEvent.id.in_(event_ids))
                .order_by(SecurityEvent.event_time.asc())
            ).all()
        )
