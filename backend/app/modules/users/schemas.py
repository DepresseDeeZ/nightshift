from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, EmailStr, Field, model_validator


class UserCreate(BaseModel):
    email: EmailStr
    full_name: str = Field(min_length=2, max_length=200)
    password: str = Field(min_length=12, max_length=256)
    role: Literal["msp_admin", "msp_technician", "client_it_lead", "client_md"]
    client_id: UUID | None = None

    @model_validator(mode="after")
    def validate_role_client_binding(self) -> "UserCreate":
        if self.role in ("msp_admin", "msp_technician") and self.client_id is not None:
            raise ValueError("MSP roles must not be bound to a client_id")
        if self.role in ("client_it_lead", "client_md") and self.client_id is None:
            raise ValueError("Client roles require a client_id")
        return self


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    email: EmailStr
    full_name: str
    role: str
    client_id: UUID | None
    mfa_enabled: bool
    is_active: bool
    created_at: datetime
