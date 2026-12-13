from datetime import UTC, datetime
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.deps import (
    AuthenticatedUser,
    get_current_user,
    get_request_ip,
    get_scoped_db,
    require_roles,
)
from app.core.rls import MSP_ROLES
from app.db.models import (
    ActionRequest,
    Case,
    CaseEvent,
    Client,
    IncidentReport,
    Investigation,
    SecurityEvent,
)
from app.modules.audit.service import write_audit_log
from app.modules.reports.deadlines import compute_case_deadlines
from app.modules.reports.schemas import (
    DeadlineOut,
    IncidentReportOut,
    ReportDraftCreate,
    ReportExportOut,
    ReportUpdateRequest,
)
from app.modules.reports.templates import render_report_draft

router = APIRouter(tags=["reports"])


@router.get("/cases/{case_id}/deadlines", response_model=list[DeadlineOut])
def get_case_deadlines(
    case_id: UUID,
    _user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_scoped_db),
) -> list[dict]:
    case = db.get(Case, case_id)
    if case is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Case not found")
    if not case.is_potentially_reportable:
        return []
    awareness = case.awareness_at or case.created_at
    return compute_case_deadlines(awareness, gdpr_possible_breach=case.gdpr_possible_breach)


@router.get("/reports", response_model=list[IncidentReportOut])
def list_reports(
    case_id: UUID | None = Query(default=None),
    client_id: UUID | None = Query(default=None),
    report_type: str | None = Query(default=None),
    language: str | None = Query(default=None),
    _user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_scoped_db),
) -> list[IncidentReport]:
    stmt = select(IncidentReport).order_by(IncidentReport.updated_at.desc())
    if case_id is not None:
        stmt = stmt.where(IncidentReport.case_id == case_id)
    if client_id is not None:
        stmt = stmt.where(IncidentReport.client_id == client_id)
    if report_type is not None:
        stmt = stmt.where(IncidentReport.report_type == report_type)
    if language is not None:
        stmt = stmt.where(IncidentReport.language == language)
    return list(db.scalars(stmt).all())


@router.post(
    "/cases/{case_id}/reports/draft",
    response_model=IncidentReportOut,
    status_code=status.HTTP_201_CREATED,
)
def create_report_draft(
    case_id: UUID,
    payload: ReportDraftCreate,
    request: Request,
    user: AuthenticatedUser = Depends(require_roles("msp_admin", "msp_technician")),
    db: Session = Depends(get_scoped_db),
) -> IncidentReport:
    case = db.get(Case, case_id)
    if case is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Case not found")
    client = db.get(Client, case.client_id)
    if client is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Client not found")

    if not case.is_potentially_reportable:
        case.is_potentially_reportable = True
    if case.awareness_at is None:
        case.awareness_at = datetime.now(UTC)
    if payload.report_type == "gdpr_breach" and not case.gdpr_possible_breach:
        case.gdpr_possible_breach = True

    deadlines = compute_case_deadlines(
        case.awareness_at, gdpr_possible_breach=True
    )
    due_at = next(
        (d["due_at"] for d in deadlines if d["report_type"] == payload.report_type),
        None,
    )

    investigation = db.scalar(
        select(Investigation)
        .where(Investigation.case_id == case.id, Investigation.validation_status == "valid")
        .order_by(Investigation.created_at.desc())
    )
    actions = list(
        db.scalars(
            select(ActionRequest)
            .where(ActionRequest.case_id == case.id)
            .order_by(ActionRequest.created_at.asc())
        ).all()
    )
    event_ids = list(
        db.scalars(select(CaseEvent.event_id).where(CaseEvent.case_id == case.id)).all()
    )
    events: list[SecurityEvent] = []
    if event_ids:
        events = list(
            db.scalars(
                select(SecurityEvent)
                .where(SecurityEvent.id.in_(event_ids))
                .order_by(SecurityEvent.event_time.asc())
            ).all()
        )

    title, md, content_json = render_report_draft(
        report_type=payload.report_type,
        language=payload.language,
        client=client,
        case=case,
        investigation=investigation,
        actions=actions,
        events=events,
        due_at=due_at,
    )

    report = IncidentReport(
        client_id=case.client_id,
        case_id=case.id,
        report_type=payload.report_type,
        language=payload.language,
        status="draft",
        is_draft=True,
        due_at=due_at,
        title=title,
        content_markdown=md,
        content_json=content_json,
        created_by=user.id,
        updated_by=user.id,
    )
    db.add(report)
    db.flush()

    write_audit_log(
        db,
        actor_user_id=user.id,
        actor_email=user.email,
        actor_role=user.role,
        client_id=case.client_id,
        action="report.draft_created",
        target_type="incident_report",
        target_id=str(report.id),
        ip_address=get_request_ip(request),
        details={
            "case_id": str(case.id),
            "report_type": payload.report_type,
            "language": payload.language,
        },
    )
    return report


@router.patch("/reports/{report_id}", response_model=IncidentReportOut)
def update_report_draft(
    report_id: UUID,
    payload: ReportUpdateRequest,
    request: Request,
    user: AuthenticatedUser = Depends(require_roles("msp_admin", "msp_technician")),
    db: Session = Depends(get_scoped_db),
) -> IncidentReport:
    report = db.get(IncidentReport, report_id)
    if report is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Report not found")

    if payload.title is not None:
        report.title = payload.title
    if payload.content_markdown is not None:
        report.content_markdown = payload.content_markdown
    if payload.status is not None:
        report.status = payload.status
    report.updated_by = user.id

    write_audit_log(
        db,
        actor_user_id=user.id,
        actor_email=user.email,
        actor_role=user.role,
        client_id=report.client_id,
        action="report.draft_updated",
        target_type="incident_report",
        target_id=str(report.id),
        ip_address=get_request_ip(request),
    )
    return report


@router.post("/reports/{report_id}/export", response_model=ReportExportOut)
def export_report_draft(
    report_id: UUID,
    request: Request,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_scoped_db),
) -> ReportExportOut:
    report = db.get(IncidentReport, report_id)
    if report is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Report not found")

    if user.role in MSP_ROLES:
        report.status = "exported"
        report.exported_at = datetime.now(UTC)
        report.updated_by = user.id

    write_audit_log(
        db,
        actor_user_id=user.id,
        actor_email=user.email,
        actor_role=user.role,
        client_id=report.client_id,
        action="report.exported",
        target_type="incident_report",
        target_id=str(report.id),
        ip_address=get_request_ip(request),
        details={"report_type": report.report_type, "language": report.language, "is_draft": True},
    )
    filename = f"{report.report_type}_{report.language}_{str(report.id)[:8]}_DRAFT.md"
    return ReportExportOut(
        report_id=report.id,
        filename=filename,
        is_draft=report.is_draft,
        content_markdown=report.content_markdown,
        content_json=report.content_json,
    )
