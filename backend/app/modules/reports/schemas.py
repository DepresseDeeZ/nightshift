from datetime import datetime
from typing import Any, Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field


class DeadlineOut(BaseModel):
    report_type: str
    label_de: str
    label_en: str
    due_at: datetime
    remaining_seconds: int
    is_overdue: bool


class ReportDraftCreate(BaseModel):
    report_type: Literal["nis2_early_warning", "nis2_notification", "nis2_final", "gdpr_breach"]
    language: Literal["de", "en"] = "de"


class ReportUpdateRequest(BaseModel):
    title: str | None = Field(default=None, min_length=3, max_length=240)
    content_markdown: str | None = Field(default=None, min_length=10)
    status: Literal["draft", "in_review"] | None = None


class IncidentReportOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    client_id: UUID
    case_id: UUID
    report_type: str
    language: str
    status: str
    is_draft: bool
    due_at: datetime | None
    title: str
    content_markdown: str
    content_json: dict[str, Any]
    exported_at: datetime | None
    created_at: datetime
    updated_at: datetime


class ReportExportOut(BaseModel):
    report_id: UUID
    filename: str
    is_draft: bool
    content_markdown: str
    content_json: dict[str, Any]
