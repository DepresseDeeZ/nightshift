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
    Client,
    Investigation,
    MonthlySignoff,
)
from app.modules.audit.service import write_audit_log
from app.modules.portal.schemas import (
    MonthlySignoffOut,
    MonthlySignoffRequest,
    MonthlySummaryOut,
    PortalIncidentOut,
)

router = APIRouter(prefix="/portal", tags=["portal"])


def _resolve_portal_client(
    db: Session, user: AuthenticatedUser, requested_client_id: UUID | None
) -> Client:
    target_id = user.client_id if user.role in CLIENT_ROLES else requested_client_id
    if target_id is None:
        first_client = db.scalar(select(Client).order_by(Client.name).limit(1))
        if first_client is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="No clients found")
        return first_client
    client = db.get(Client, target_id)
    if client is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Client not found")
    return client


@router.get("/incidents", response_model=list[PortalIncidentOut])
def list_portal_incidents(
    client_id: UUID | None = Query(default=None),
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_scoped_db),
) -> list[PortalIncidentOut]:
    stmt = select(Case).order_by(Case.priority_score.desc(), Case.last_event_at.desc())
    if user.role in CLIENT_ROLES:
        stmt = stmt.where(Case.client_id == user.client_id)
    elif client_id is not None:
        stmt = stmt.where(Case.client_id == client_id)

    cases = list(db.scalars(stmt).all())
    results: list[PortalIncidentOut] = []
    for c in cases:
        inv = db.scalar(
            select(Investigation)
            .where(Investigation.case_id == c.id, Investigation.validation_status == "valid")
            .order_by(Investigation.created_at.desc())
        )
        actions = list(db.scalars(select(ActionRequest).where(ActionRequest.case_id == c.id)).all())
        comments = list(
            db.scalars(
                select(CaseComment).where(
                    CaseComment.case_id == c.id, CaseComment.is_client_visible.is_(True)
                )
            ).all()
        )
        results.append(
            PortalIncidentOut(
                case_id=c.id,
                case_number=c.case_number,
                client_id=c.client_id,
                title=c.title,
                plain_summary=inv.summary if inv else c.summary,
                severity=c.severity,
                status=c.status,
                is_potentially_reportable=c.is_potentially_reportable,
                gdpr_possible_breach=c.gdpr_possible_breach,
                actions_executed=sum(1 for a in actions if a.status == "executed_simulated"),
                actions_pending=sum(1 for a in actions if a.status == "pending_approval"),
                client_comment_count=len(comments),
                last_event_at=c.last_event_at,
            )
        )
    return results


def _build_month_stats(db: Session, client_id: UUID, period_month: str) -> dict[str, int]:
    cases = list(db.scalars(select(Case).where(Case.client_id == client_id)).all())
    month_cases = [c for c in cases if c.created_at.strftime("%Y-%m") == period_month]
    case_ids = {c.id for c in month_cases}
    actions = (
        list(db.scalars(select(ActionRequest).where(ActionRequest.case_id.in_(case_ids))).all())
        if case_ids
        else []
    )
    return {
        "total_incidents": len(month_cases),
        "critical_or_high": sum(1 for c in month_cases if c.severity in ("critical", "high")),
        "contained_or_resolved": sum(
            1 for c in month_cases if c.status in ("contained", "resolved")
        ),
        "reportable_incidents": sum(1 for c in month_cases if c.is_potentially_reportable),
        "actions_executed_simulated": sum(
            1 for a in actions if a.status == "executed_simulated"
        ),
    }


@router.get("/monthly-summary", response_model=MonthlySummaryOut)
def get_monthly_summary(
    period_month: str | None = Query(default=None, pattern=r"^\d{4}-\d{2}$"),
    client_id: UUID | None = Query(default=None),
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_scoped_db),
) -> MonthlySummaryOut:
    client = _resolve_portal_client(db, user, client_id)
    month = period_month or datetime.now(UTC).strftime("%Y-%m")
    stats = _build_month_stats(db, client.id, month)
    signoff = db.scalar(
        select(MonthlySignoff).where(
            MonthlySignoff.client_id == client.id,
            MonthlySignoff.period_month == month,
        )
    )
    return MonthlySummaryOut(
        client_id=client.id,
        client_name=client.name,
        period_month=month,
        **stats,
        signoff=MonthlySignoffOut.model_validate(signoff) if signoff else None,
    )


@router.post("/monthly-summary/sign-off", response_model=MonthlySignoffOut)
def sign_off_monthly_summary(
    payload: MonthlySignoffRequest,
    request: Request,
    user: AuthenticatedUser = Depends(require_roles("client_md", "msp_admin")),
    db: Session = Depends(get_scoped_db),
) -> MonthlySignoff:
    client = _resolve_portal_client(db, user, payload.client_id)
    month = payload.period_month or datetime.now(UTC).strftime("%Y-%m")
    stats = _build_month_stats(db, client.id, month)
    now = datetime.now(UTC)

    signoff = db.scalar(
        select(MonthlySignoff).where(
            MonthlySignoff.client_id == client.id,
            MonthlySignoff.period_month == month,
        )
    )
    if signoff is None:
        signoff = MonthlySignoff(
            client_id=client.id,
            period_month=month,
            summary_json=stats,
            signed_off_by=user.id,
            signed_off_email=user.email,
            signed_off_at=now,
            note=payload.note,
        )
        db.add(signoff)
        db.flush()
    else:
        signoff.summary_json = stats
        signoff.signed_off_by = user.id
        signoff.signed_off_email = user.email
        signoff.signed_off_at = now
        signoff.note = payload.note

    write_audit_log(
        db,
        actor_user_id=user.id,
        actor_email=user.email,
        actor_role=user.role,
        client_id=client.id,
        action="portal.monthly_signoff",
        target_type="monthly_signoff",
        target_id=str(signoff.id),
        ip_address=get_request_ip(request),
        details={"period_month": month, "client_id": str(client.id)},
    )
    return signoff
