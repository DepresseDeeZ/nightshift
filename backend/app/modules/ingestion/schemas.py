from datetime import datetime
from typing import Any
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field

from app.modules.ingestion.ocsf import RawEventIn


class IngestRequest(BaseModel):
    events: list[RawEventIn] = Field(min_length=1, max_length=200)


class IngestResponse(BaseModel):
    ingested_count: int
    duplicate_count: int
    event_ids: list[UUID]
    case_ids: list[UUID]


class SecurityEventOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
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
    ingested_at: datetime
