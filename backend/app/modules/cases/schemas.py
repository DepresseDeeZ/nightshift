from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field

from app.modules.actions.schemas import ActionRequestOut
from app.modules.ai_agent.schemas import InvestigationOut
from app.modules.ingestion.schemas import SecurityEventOut


class CaseSummaryOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    client_id: UUID
    case_number: str
    title: str
    summary: str
    correlation_key: str
    rule_code: str
    severity: str
    business_impact: int
    priority_score: int
    status: str
    ai_status: str
    assigned_to: UUID | None
    primary_actor: str | None
    primary_device: str | None
    is_potentially_reportable: bool
    awareness_at: datetime | None
    gdpr_possible_breach: bool
    first_event_at: datetime
    last_event_at: datetime
    created_at: datetime
    updated_at: datetime


class CaseCommentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    case_id: UUID
    author_user_id: UUID
    author_email: str
    body: str
    is_client_visible: bool
    created_at: datetime


class CaseFeedbackOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    case_id: UUID
    reviewer_user_id: UUID
    decision: str
    corrected_verdict: str | None
    note: str
    created_at: datetime


class CaseDetailOut(BaseModel):
    case: CaseSummaryOut
    events: list[SecurityEventOut]
    comments: list[CaseCommentOut]
    feedback: list[CaseFeedbackOut]
    investigations: list[InvestigationOut] = []
    actions: list[ActionRequestOut] = []


class CaseUpdateRequest(BaseModel):
    status: Literal[
        "open", "investigating", "needs_human", "contained", "resolved", "false_positive"
    ] | None = None
    assigned_to: UUID | None = None
    is_potentially_reportable: bool | None = None
    awareness_at: datetime | None = None
    gdpr_possible_breach: bool | None = None


class CaseCommentCreate(BaseModel):
    body: str = Field(min_length=1, max_length=4000)
    is_client_visible: bool = False


class CaseFeedbackCreate(BaseModel):
    decision: Literal["agree", "disagree"]
    corrected_verdict: Literal["malicious", "suspicious", "harmless", "unsure"] | None = None
    note: str = Field(default="", max_length=2000)
