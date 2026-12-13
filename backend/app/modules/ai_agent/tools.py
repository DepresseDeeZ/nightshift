from contextlib import contextmanager
from typing import Any
from uuid import UUID

from sqlalchemy import select, text
from sqlalchemy.orm import Session

from app.core.rls import RLSContext, apply_rls_context
from app.db.models import Case, SecurityEvent
from app.db.session import get_session_factory


@contextmanager
def read_only_client_session(client_id: UUID, session_factory=None):
    """Open a read-only, single-client RLS-pinned database session for AI tools."""
    factory = session_factory or get_session_factory()
    session: Session = factory()
    try:
        session.execute(text("SET TRANSACTION READ ONLY"))
        apply_rls_context(
            session,
            RLSContext(
                role="msp_technician",
                user_id=None,
                client_id=str(client_id),
                msp_scope="single",
            ),
        )
        yield session
        session.rollback()
    finally:
        session.close()


class ReadOnlyInvestigationTools:
    def __init__(self, db: Session) -> None:
        self._db = db
        self.trace: list[dict[str, Any]] = []
        self.collected_event_ids: set[UUID] = set()

    def _serialize_event(self, ev: SecurityEvent) -> dict[str, Any]:
        self.collected_event_ids.add(ev.id)
        return {
            "id": str(ev.id),
            "event_type": ev.event_type,
            "severity_id": ev.severity_id,
            "event_time": ev.event_time.isoformat(),
            "message": ev.message,
            "actor_email": ev.actor_email,
            "device_id": ev.device_id,
            "src_ip": ev.src_ip,
            "actor": ev.actor,
            "device": ev.device,
            "resource": ev.resource,
            "src_endpoint": ev.src_endpoint,
        }

    def search_events(self, *, event_ids: list[UUID] | None = None, limit: int = 50) -> list[dict]:
        stmt = select(SecurityEvent).order_by(SecurityEvent.event_time.asc()).limit(limit)
        if event_ids is not None:
            stmt = stmt.where(SecurityEvent.id.in_(event_ids))
        rows = list(self._db.scalars(stmt).all())
        serialized = [self._serialize_event(ev) for ev in rows]
        self.trace.append(
            {
                "tool": "search_events",
                "args": {"limit": limit, "filtered_count": len(event_ids or [])},
                "returned_count": len(serialized),
            }
        )
        return serialized

    def get_user_history(self, actor_email: str | None, limit: int = 30) -> list[dict]:
        if not actor_email:
            self.trace.append({"tool": "get_user_history", "args": {}, "returned_count": 0})
            return []
        rows = list(
            self._db.scalars(
                select(SecurityEvent)
                .where(SecurityEvent.actor_email == actor_email)
                .order_by(SecurityEvent.event_time.desc())
                .limit(limit)
            ).all()
        )
        serialized = [self._serialize_event(ev) for ev in rows]
        self.trace.append(
            {
                "tool": "get_user_history",
                "args": {"actor_email": actor_email, "limit": limit},
                "returned_count": len(serialized),
            }
        )
        return serialized

    def get_device_info(self, device_id: str | None, limit: int = 30) -> list[dict]:
        if not device_id:
            self.trace.append({"tool": "get_device_info", "args": {}, "returned_count": 0})
            return []
        rows = list(
            self._db.scalars(
                select(SecurityEvent)
                .where(SecurityEvent.device_id == device_id)
                .order_by(SecurityEvent.event_time.desc())
                .limit(limit)
            ).all()
        )
        serialized = [self._serialize_event(ev) for ev in rows]
        self.trace.append(
            {
                "tool": "get_device_info",
                "args": {"device_id": device_id, "limit": limit},
                "returned_count": len(serialized),
            }
        )
        return serialized

    def get_related_cases(
        self,
        *,
        current_case_id: UUID,
        actor_email: str | None,
        device_id: str | None,
        limit: int = 10,
    ) -> list[dict]:
        stmt = (
            select(Case)
            .where(Case.id != current_case_id)
            .order_by(Case.last_event_at.desc())
            .limit(limit)
        )
        if actor_email:
            stmt = stmt.where(Case.primary_actor == actor_email)
        elif device_id:
            stmt = stmt.where(Case.primary_device == device_id)
        rows = list(self._db.scalars(stmt).all())
        result = [
            {
                "id": str(c.id),
                "case_number": c.case_number,
                "title": c.title,
                "severity": c.severity,
                "status": c.status,
            }
            for c in rows
        ]
        self.trace.append(
            {
                "tool": "get_related_cases",
                "args": {"actor_email": actor_email, "device_id": device_id},
                "returned_count": len(result),
            }
        )
        return result
