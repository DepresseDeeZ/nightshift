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
from app.db.models import ActionRequest, Case, Investigation
from app.modules.actions.schemas import ActionDecisionRequest, ActionRequestOut, InvestigateResponse
from app.modules.ai_agent.schemas import InvestigationOut
from app.modules.ai_agent.service import investigate_case
from app.modules.audit.service import write_audit_log
from app.modules.policy.engine import SimulatedActionExecutor

router = APIRouter(tags=["investigations_and_actions"])


@router.post("/cases/{case_id}/investigate", response_model=InvestigateResponse)
def trigger_case_investigation(
    case_id: UUID,
    request: Request,
    user: AuthenticatedUser = Depends(require_roles("msp_admin", "msp_technician")),
    db: Session = Depends(get_scoped_db),
) -> InvestigateResponse:
    investigation, actions = investigate_case(
        db,
        case_id=case_id,
        actor_user_id=user.id,
        actor_email=user.email,
        actor_role=user.role,
        ip_address=get_request_ip(request),
    )
    return InvestigateResponse(
        investigation=InvestigationOut.model_validate(investigation),
        actions=[ActionRequestOut.model_validate(a) for a in actions],
    )


@router.get("/cases/{case_id}/investigations", response_model=list[InvestigationOut])
def list_case_investigations(
    case_id: UUID,
    _user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_scoped_db),
) -> list[Investigation]:
    case = db.get(Case, case_id)
    if case is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Case not found")
    return list(
        db.scalars(
            select(Investigation)
            .where(Investigation.case_id == case_id)
            .order_by(Investigation.created_at.desc())
        ).all()
    )


@router.get("/approvals", response_model=list[ActionRequestOut])
def list_approvals(
    status_filter: str | None = Query(default="pending_approval", alias="status"),
    client_id: UUID | None = Query(default=None),
    _user: AuthenticatedUser = Depends(require_roles("msp_admin", "msp_technician")),
    db: Session = Depends(get_scoped_db),
) -> list[ActionRequest]:
    stmt = select(ActionRequest).order_by(ActionRequest.created_at.desc())
    if status_filter is not None:
        stmt = stmt.where(ActionRequest.status == status_filter)
    if client_id is not None:
        stmt = stmt.where(ActionRequest.client_id == client_id)
    return list(db.scalars(stmt).all())


@router.post("/actions/{action_id}/approve", response_model=ActionRequestOut)
def approve_action(
    action_id: UUID,
    payload: ActionDecisionRequest,
    request: Request,
    user: AuthenticatedUser = Depends(require_roles("msp_admin", "msp_technician")),
    db: Session = Depends(get_scoped_db),
) -> ActionRequest:
    action_req = db.get(ActionRequest, action_id)
    if action_req is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Action not found")
    if action_req.status != "pending_approval":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Action cannot be approved from status '{action_req.status}'",
        )

    case = db.get(Case, action_req.case_id)
    case_number = case.case_number if case else str(action_req.case_id)
    now = datetime.now(UTC)

    action_req.decided_by = user.id
    action_req.decision_note = payload.note
    action_req.decided_at = now
    action_req.executed_at = now
    action_req.status = "executed_simulated"
    action_req.is_simulated = True
    action_req.execution_result = SimulatedActionExecutor.execute(
        action_req.action_type, action_req.target, case_number
    )
    if case is not None and case.status in ("open", "investigating", "needs_human"):
        case.status = "contained"

    write_audit_log(
        db,
        actor_user_id=user.id,
        actor_email=user.email,
        actor_role=user.role,
        client_id=action_req.client_id,
        action="action.approved_and_executed_simulated",
        target_type="action_request",
        target_id=str(action_req.id),
        ip_address=get_request_ip(request),
        details={
            "case_id": str(action_req.case_id),
            "action_type": action_req.action_type,
            "target": action_req.target,
            "is_simulated": True,
        },
    )
    return action_req


@router.post("/actions/{action_id}/reject", response_model=ActionRequestOut)
def reject_action(
    action_id: UUID,
    payload: ActionDecisionRequest,
    request: Request,
    user: AuthenticatedUser = Depends(require_roles("msp_admin", "msp_technician")),
    db: Session = Depends(get_scoped_db),
) -> ActionRequest:
    action_req = db.get(ActionRequest, action_id)
    if action_req is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Action not found")
    if action_req.status != "pending_approval":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Action cannot be rejected from status '{action_req.status}'",
        )

    action_req.decided_by = user.id
    action_req.decision_note = payload.note
    action_req.decided_at = datetime.now(UTC)
    action_req.status = "rejected"

    write_audit_log(
        db,
        actor_user_id=user.id,
        actor_email=user.email,
        actor_role=user.role,
        client_id=action_req.client_id,
        action="action.rejected",
        target_type="action_request",
        target_id=str(action_req.id),
        ip_address=get_request_ip(request),
        details={
            "case_id": str(action_req.case_id),
            "action_type": action_req.action_type,
            "note": payload.note,
        },
    )
    return action_req
