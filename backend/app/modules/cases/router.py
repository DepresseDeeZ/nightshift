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
from app.core.rls import CLIENT_ROLES
from app.db.models import (
    ActionRequest,
    Case,
    CaseComment,
    CaseEvent,
    CaseFeedback,
    Investigation,
    SecurityEvent,
)
from app.modules.audit.service import write_audit_log
from app.modules.cases.schemas import (
    CaseCommentCreate,
    CaseCommentOut,
    CaseDetailOut,
    CaseFeedbackCreate,
    CaseFeedbackOut,
    CaseSummaryOut,
    CaseUpdateRequest,
)

router = APIRouter(prefix="/cases", tags=["cases"])


@router.get("", response_model=list[CaseSummaryOut])
def list_cases(
    client_id: UUID | None = Query(default=None),
    status_filter: str | None = Query(default=None, alias="status"),
    severity: str | None = Query(default=None),
    limit: int = Query(default=100, ge=1, le=500),
    _user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_scoped_db),
) -> list[Case]:
    stmt = select(Case).order_by(Case.priority_score.desc(), Case.last_event_at.desc()).limit(limit)
    if client_id is not None:
        stmt = stmt.where(Case.client_id == client_id)
    if status_filter is not None:
        stmt = stmt.where(Case.status == status_filter)
    if severity is not None:
        stmt = stmt.where(Case.severity == severity)
    return list(db.scalars(stmt).all())


@router.get("/{case_id}", response_model=CaseDetailOut)
def get_case_detail(
    case_id: UUID,
    _user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_scoped_db),
) -> CaseDetailOut:
    case = db.get(Case, case_id)
    if case is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Case not found")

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

    comments = list(
        db.scalars(
            select(CaseComment)
            .where(CaseComment.case_id == case.id)
            .order_by(CaseComment.created_at.asc())
        ).all()
    )
    feedback = list(
        db.scalars(
            select(CaseFeedback)
            .where(CaseFeedback.case_id == case.id)
            .order_by(CaseFeedback.created_at.desc())
        ).all()
    )
    investigations = list(
        db.scalars(
            select(Investigation)
            .where(Investigation.case_id == case.id)
            .order_by(Investigation.created_at.desc())
        ).all()
    )
    actions = list(
        db.scalars(
            select(ActionRequest)
            .where(ActionRequest.case_id == case.id)
            .order_by(ActionRequest.created_at.asc())
        ).all()
    )
    return CaseDetailOut(
        case=CaseSummaryOut.model_validate(case),
        events=events,
        comments=comments,
        feedback=feedback,
        investigations=investigations,
        actions=actions,
    )


@router.patch("/{case_id}", response_model=CaseSummaryOut)
def update_case(
    case_id: UUID,
    payload: CaseUpdateRequest,
    request: Request,
    user: AuthenticatedUser = Depends(require_roles("msp_admin", "msp_technician")),
    db: Session = Depends(get_scoped_db),
) -> Case:
    case = db.get(Case, case_id)
    if case is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Case not found")

    changes: dict[str, object] = {}
    if payload.status is not None:
        case.status = payload.status
        changes["status"] = payload.status
    if payload.assigned_to is not None:
        case.assigned_to = payload.assigned_to
        changes["assigned_to"] = str(payload.assigned_to)
    if payload.is_potentially_reportable is not None:
        case.is_potentially_reportable = payload.is_potentially_reportable
        changes["is_potentially_reportable"] = payload.is_potentially_reportable
        if payload.is_potentially_reportable and case.awareness_at is None:
            case.awareness_at = payload.awareness_at or datetime.now(UTC)
    if payload.awareness_at is not None:
        case.awareness_at = payload.awareness_at
    if payload.gdpr_possible_breach is not None:
        case.gdpr_possible_breach = payload.gdpr_possible_breach
        changes["gdpr_possible_breach"] = payload.gdpr_possible_breach

    write_audit_log(
        db,
        actor_user_id=user.id,
        actor_email=user.email,
        actor_role=user.role,
        client_id=case.client_id,
        action="case.updated",
        target_type="case",
        target_id=str(case.id),
        ip_address=get_request_ip(request),
        details=changes,
    )
    return case


@router.post(
    "/{case_id}/comments",
    response_model=CaseCommentOut,
    status_code=status.HTTP_201_CREATED,
)
def add_case_comment(
    case_id: UUID,
    payload: CaseCommentCreate,
    request: Request,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_scoped_db),
) -> CaseComment:
    case = db.get(Case, case_id)
    if case is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Case not found")

    is_visible = True if user.role in CLIENT_ROLES else payload.is_client_visible
    comment = CaseComment(
        client_id=case.client_id,
        case_id=case.id,
        author_user_id=user.id,
        author_email=user.email,
        body=payload.body,
        is_client_visible=is_visible,
    )
    db.add(comment)
    db.flush()

    write_audit_log(
        db,
        actor_user_id=user.id,
        actor_email=user.email,
        actor_role=user.role,
        client_id=case.client_id,
        action="case.comment_added",
        target_type="case",
        target_id=str(case.id),
        ip_address=get_request_ip(request),
        details={"comment_id": str(comment.id), "is_client_visible": is_visible},
    )
    return comment


@router.post(
    "/{case_id}/feedback",
    response_model=CaseFeedbackOut,
    status_code=status.HTTP_201_CREATED,
)
def add_case_feedback(
    case_id: UUID,
    payload: CaseFeedbackCreate,
    request: Request,
    user: AuthenticatedUser = Depends(require_roles("msp_admin", "msp_technician")),
    db: Session = Depends(get_scoped_db),
) -> CaseFeedback:
    case = db.get(Case, case_id)
    if case is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Case not found")

    fb = CaseFeedback(
        client_id=case.client_id,
        case_id=case.id,
        reviewer_user_id=user.id,
        decision=payload.decision,
        corrected_verdict=payload.corrected_verdict,
        note=payload.note,
    )
    db.add(fb)
    db.flush()

    write_audit_log(
        db,
        actor_user_id=user.id,
        actor_email=user.email,
        actor_role=user.role,
        client_id=case.client_id,
        action="case.feedback_recorded",
        target_type="case",
        target_id=str(case.id),
        ip_address=get_request_ip(request),
        details={"decision": payload.decision, "corrected_verdict": payload.corrected_verdict},
    )
    return fb
