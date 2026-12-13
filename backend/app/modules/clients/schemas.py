from datetime import datetime
from typing import Any, Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field


class ClientCreate(BaseModel):
    name: str = Field(min_length=2, max_length=200)
    slug: str = Field(min_length=2, max_length=100, pattern=r"^[a-z0-9-]+$")
    industry: str = Field(default="Manufacturing", max_length=120)
    country: str = Field(default="DE", min_length=2, max_length=2)
    protected_user_count: int = Field(default=100, ge=1, le=100000)
    nis2_regulated: bool = True


class ClientOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    name: str
    slug: str
    industry: str
    country: str
    protected_user_count: int
    nis2_regulated: bool
    is_active: bool
    created_at: datetime


class PolicyOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    client_id: UUID
    action_type: str
    mode: str
    protected_targets: dict[str, Any]
    updated_at: datetime


class PolicyUpdate(BaseModel):
    mode: Literal["forbidden", "needs_approval", "automatic"]
    protected_targets: dict[str, Any] | None = None
