from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, model_validator


class ConnectorCreate(BaseModel):
    client_id: UUID
    provider: Literal["microsoft_graph"] = "microsoft_graph"
    display_name: str = Field(min_length=2, max_length=160)
    mode: Literal["dry_run", "live"] = "dry_run"
    tenant_id: str = Field(min_length=4, max_length=128)
    azure_client_id: str = Field(min_length=4, max_length=128)
    client_secret: str | None = Field(default=None, max_length=512)
    enabled: bool = True

    @model_validator(mode="after")
    def validate_live_secret(self) -> "ConnectorCreate":
        if self.mode == "live" and (not self.client_secret or not self.client_secret.strip()):
            raise ValueError("client_secret is required when mode is 'live'")
        return self


class ConnectorUpdate(BaseModel):
    display_name: str | None = Field(default=None, min_length=2, max_length=160)
    mode: Literal["dry_run", "live"] | None = None
    tenant_id: str | None = Field(default=None, min_length=4, max_length=128)
    azure_client_id: str | None = Field(default=None, min_length=4, max_length=128)
    client_secret: str | None = Field(default=None, max_length=512)
    enabled: bool | None = None


class ConnectorOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    client_id: UUID
    provider: str
    display_name: str
    mode: str
    tenant_id: str
    azure_client_id: str
    has_client_secret: bool
    scopes: list[str]
    enabled: bool
    last_synced_at: datetime | None
    last_sync_status: str
    last_sync_error: str | None
    last_event_cursor: datetime | None
    total_events_ingested: int
    created_at: datetime
    updated_at: datetime


class ConnectorTestResult(BaseModel):
    ok: bool
    mode: str
    message: str
    endpoints: dict[str, str]


class ConnectorSyncRequest(BaseModel):
    auto_investigate: bool = True


class ConnectorSyncResult(BaseModel):
    connector_id: UUID
    mode: str
    fetched_count: int
    ingested_count: int
    duplicate_count: int
    case_ids: list[UUID]
    investigated_case_ids: list[UUID]
    synced_at: datetime
