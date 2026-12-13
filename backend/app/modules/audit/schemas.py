from datetime import datetime
from typing import Any
from uuid import UUID

from pydantic import BaseModel, ConfigDict


class AuditLogOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    actor_user_id: UUID | None
    actor_email: str | None
    actor_role: str | None
    client_id: UUID | None
    action: str
    target_type: str
    target_id: str | None
    outcome: str
    ip_address: str | None
    details: dict[str, Any]
    created_at: datetime
