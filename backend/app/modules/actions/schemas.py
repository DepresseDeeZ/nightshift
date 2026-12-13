from datetime import datetime
from typing import Any
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field

from app.modules.ai_agent.schemas import InvestigationOut


class ActionRequestOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    client_id: UUID
    case_id: UUID
    investigation_id: UUID | None
    action_type: str
    target: str
    reason: str
    evidence_event_ids: list[str]
    policy_mode_snapshot: str
    status: str
    is_simulated: bool
    requested_by: str
    decided_by: UUID | None
    decision_note: str | None
    decided_at: datetime | None
    executed_at: datetime | None
    execution_result: dict[str, Any]
    created_at: datetime


class ActionDecisionRequest(BaseModel):
    note: str = Field(default="", max_length=1000)


class InvestigateResponse(BaseModel):
    investigation: InvestigationOut
    actions: list[ActionRequestOut]
