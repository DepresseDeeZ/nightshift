from datetime import UTC, datetime
from typing import Any, Literal
from uuid import UUID

from pydantic import BaseModel, Field

from app.interfaces.event_store import EventWriteRecord

EventType = Literal["sign_in", "mfa_prompt", "mailbox_rule", "file_access", "endpoint_alert"]

# OCSF v1.3.0 (category_uid, class_uid, default activity_id)
EVENT_TYPE_TO_OCSF: dict[str, tuple[int, int, int]] = {
    "sign_in": (3, 3002, 1),         # Identity & Access Management -> Authentication
    "mfa_prompt": (3, 3002, 1),      # Identity & Access Management -> Authentication
    "mailbox_rule": (6, 6003, 1),    # Application Activity -> API Activity
    "file_access": (1, 1001, 1),     # System Activity -> File System Activity
    "endpoint_alert": (2, 2004, 1),  # Findings -> Detection Finding
}


class RawEventIn(BaseModel):
    client_id: UUID
    external_event_id: str = Field(min_length=1, max_length=160)
    source_provider: str = Field(default="api", min_length=1, max_length=64)
    event_type: EventType
    severity_id: int = Field(ge=1, le=5)
    event_time: datetime | None = None
    message: str = Field(min_length=1, max_length=4000)
    actor_email: str | None = Field(default=None, max_length=255)
    device_id: str | None = Field(default=None, max_length=128)
    src_ip: str | None = Field(default=None, max_length=64)
    actor: dict[str, Any] = Field(default_factory=dict)
    device: dict[str, Any] = Field(default_factory=dict)
    resource: dict[str, Any] = Field(default_factory=dict)
    src_endpoint: dict[str, Any] = Field(default_factory=dict)
    raw_data: dict[str, Any] = Field(default_factory=dict)


def normalize_to_ocsf(raw: RawEventIn) -> EventWriteRecord:
    category_uid, class_uid, activity_id = EVENT_TYPE_TO_OCSF[raw.event_type]
    event_time = raw.event_time or datetime.now(UTC)
    if event_time.tzinfo is None:
        event_time = event_time.replace(tzinfo=UTC)

    actor_email = raw.actor_email.lower() if raw.actor_email else None
    actor = dict(raw.actor)
    if actor_email and "email" not in actor:
        actor["email"] = actor_email

    device = dict(raw.device)
    if raw.device_id and "uid" not in device:
        device["uid"] = raw.device_id

    src_endpoint = dict(raw.src_endpoint)
    if raw.src_ip and "ip" not in src_endpoint:
        src_endpoint["ip"] = raw.src_ip

    return EventWriteRecord(
        client_id=raw.client_id,
        external_event_id=raw.external_event_id,
        source_provider=raw.source_provider,
        ocsf_version="1.3.0",
        category_uid=category_uid,
        class_uid=class_uid,
        activity_id=activity_id,
        event_type=raw.event_type,
        severity_id=raw.severity_id,
        event_time=event_time,
        message=raw.message,
        actor_email=actor_email,
        device_id=raw.device_id,
        src_ip=raw.src_ip,
        actor=actor,
        device=device,
        resource=dict(raw.resource),
        src_endpoint=src_endpoint,
        raw_data=dict(raw.raw_data),
    )
