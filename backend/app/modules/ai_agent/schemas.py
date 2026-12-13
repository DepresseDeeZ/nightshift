from datetime import datetime
from typing import Any, Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field


class TimelineItem(BaseModel):
    timestamp: datetime
    event_id: UUID
    summary: str = Field(min_length=1, max_length=500)


class EvidenceClaim(BaseModel):
    statement: str = Field(min_length=1, max_length=1000)
    evidence_event_ids: list[UUID] = Field(min_length=1)


class RecommendedActionItem(BaseModel):
    action_type: Literal["end_sessions", "block_signin", "disable_mail_rule", "isolate_device"]
    target: str = Field(min_length=1, max_length=255)
    reason: str = Field(min_length=1, max_length=1000)
    evidence_event_ids: list[UUID] = Field(min_length=1)


class ReasoningStep(BaseModel):
    step: str = Field(min_length=1, max_length=120)
    detail: str = Field(min_length=1, max_length=1000)


class InvestigationOutput(BaseModel):
    verdict: Literal["malicious", "suspicious", "harmless", "unsure"]
    confidence: float = Field(ge=0.0, le=1.0)
    summary: str = Field(min_length=1, max_length=4000)
    timeline: list[TimelineItem] = Field(min_length=1)
    claims: list[EvidenceClaim] = Field(min_length=1)
    recommended_actions: list[RecommendedActionItem] = Field(default_factory=list)
    reasoning_steps: list[ReasoningStep] = Field(min_length=1)


class InvestigationOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    client_id: UUID
    case_id: UUID
    provider: str
    model: str
    verdict: str | None
    confidence: float | None
    summary: str
    timeline: list[dict[str, Any]]
    claims: list[dict[str, Any]]
    recommended_actions: list[dict[str, Any]]
    reasoning_steps: list[dict[str, Any]]
    tool_trace: list[dict[str, Any]]
    prompt_injection_detected: bool
    validation_status: str
    validation_error: str | None
    token_usage: dict[str, Any]
    cost_usd: float
    duration_ms: int
    created_at: datetime
