from datetime import datetime
from typing import Any
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field


class PortalIncidentOut(BaseModel):
    case_id: UUID
    case_number: str
    client_id: UUID
    title: str
    plain_summary: str
    severity: str
    status: str
    is_potentially_reportable: bool
    gdpr_possible_breach: bool
    actions_executed: int
    actions_pending: int
    client_comment_count: int
    last_event_at: datetime


class MonthlySignoffOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    client_id: UUID
    period_month: str
    summary_json: dict[str, Any]
    signed_off_by: UUID | None
    signed_off_email: str | None
    signed_off_at: datetime | None
    note: str


class MonthlySummaryOut(BaseModel):
    client_id: UUID
    client_name: str
    period_month: str
    total_incidents: int
    critical_or_high: int
    contained_or_resolved: int
    reportable_incidents: int
    actions_executed_simulated: int
    signoff: MonthlySignoffOut | None


class MonthlySignoffRequest(BaseModel):
    period_month: str | None = Field(default=None, pattern=r"^\d{4}-\d{2}$")
    client_id: UUID | None = None
    note: str = Field(default="", max_length=1000)
