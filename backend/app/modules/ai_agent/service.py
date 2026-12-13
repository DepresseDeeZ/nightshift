from uuid import UUID

from fastapi import HTTPException, status
from pydantic import ValidationError
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db.models import ActionRequest, Case, CaseEvent, Client, Investigation
from app.interfaces.llm_provider import InvestigationContext, LLMProvider, get_llm_provider
from app.modules.ai_agent.tools import ReadOnlyInvestigationTools, read_only_client_session
from app.modules.ai_agent.validator import EvidenceValidationError, validate_investigation_output
from app.modules.audit.service import write_audit_log
from app.modules.policy.engine import PolicyEngine

_policy_engine = PolicyEngine()


def investigate_case(
    db: Session,
    *,
    case_id: UUID,
    actor_user_id: UUID | None,
    actor_email: str | None,
    actor_role: str | None,
    ip_address: str | None,
    provider: LLMProvider | None = None,
    session_factory=None,
) -> tuple[Investigation, list[ActionRequest]]:
    case = db.get(Case, case_id)
    if case is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Case not found")

    client = db.get(Client, case.client_id)
    client_name = client.name if client else str(case.client_id)
    case.ai_status = "running"

    case_event_ids = list(
        db.scalars(select(CaseEvent.event_id).where(CaseEvent.case_id == case.id)).all()
    )

    with read_only_client_session(case.client_id, session_factory=session_factory) as ro_db:
        tools = ReadOnlyInvestigationTools(ro_db)
        events = tools.search_events(event_ids=case_event_ids or None, limit=50)
        user_history = tools.get_user_history(case.primary_actor, limit=30)
        device_history = tools.get_device_info(case.primary_device, limit=30)
        related_cases = tools.get_related_cases(
            current_case_id=case.id,
            actor_email=case.primary_actor,
            device_id=case.primary_device,
            limit=10,
        )
        allowed_event_ids = set(tools.collected_event_ids)
        tool_trace = list(tools.trace)

    ctx = InvestigationContext(
        case_id=str(case.id),
        case_number=case.case_number,
        client_id=str(case.client_id),
        client_name=client_name,
        title=case.title,
        severity=case.severity,
        primary_actor=case.primary_actor,
        primary_device=case.primary_device,
        events=events,
        user_history=user_history,
        device_history=device_history,
        related_cases=related_cases,
        tool_trace=tool_trace,
    )

    active_provider = provider or get_llm_provider()

    try:
        raw_result = active_provider.investigate(ctx)
    except Exception as exc:
        inv = Investigation(
            client_id=case.client_id,
            case_id=case.id,
            provider=type(active_provider).__name__,
            model="unavailable",
            verdict="unsure",
            confidence=0.0,
            summary="AI investigation unavailable; escalated to human analyst.",
            tool_trace=tool_trace,
            validation_status="provider_error",
            validation_error=str(exc)[:2000],
        )
        db.add(inv)
        case.ai_status = "failed"
        case.status = "needs_human"
        db.flush()
        write_audit_log(
            db,
            actor_user_id=actor_user_id,
            actor_email=actor_email,
            actor_role=actor_role,
            client_id=case.client_id,
            action="ai.investigation.provider_error",
            target_type="case",
            target_id=str(case.id),
            outcome="failure",
            ip_address=ip_address,
            details={"error": str(exc)[:500]},
        )
        return inv, []

    try:
        validated = validate_investigation_output(raw_result.raw_output, allowed_event_ids)
    except (ValidationError, EvidenceValidationError) as exc:
        inv = Investigation(
            client_id=case.client_id,
            case_id=case.id,
            provider=raw_result.provider,
            model=raw_result.model,
            verdict="unsure",
            confidence=0.0,
            summary="AI output failed strict evidence validation; escalated to human analyst.",
            tool_trace=tool_trace,
            prompt_injection_detected=raw_result.prompt_injection_detected,
            validation_status="rejected",
            validation_error=str(exc)[:2000],
            token_usage=raw_result.token_usage,
            cost_usd=raw_result.cost_usd,
            duration_ms=raw_result.duration_ms,
        )
        db.add(inv)
        case.ai_status = "failed"
        case.status = "needs_human"
        db.flush()
        write_audit_log(
            db,
            actor_user_id=actor_user_id,
            actor_email=actor_email,
            actor_role=actor_role,
            client_id=case.client_id,
            action="ai.investigation.validation_failed",
            target_type="case",
            target_id=str(case.id),
            outcome="failure",
            ip_address=ip_address,
            details={"error": str(exc)[:500]},
        )
        return inv, []

    inv = Investigation(
        client_id=case.client_id,
        case_id=case.id,
        provider=raw_result.provider,
        model=raw_result.model,
        verdict=validated.verdict,
        confidence=validated.confidence,
        summary=validated.summary,
        timeline=[item.model_dump(mode="json") for item in validated.timeline],
        claims=[c.model_dump(mode="json") for c in validated.claims],
        recommended_actions=[a.model_dump(mode="json") for a in validated.recommended_actions],
        reasoning_steps=[r.model_dump(mode="json") for r in validated.reasoning_steps],
        tool_trace=tool_trace,
        prompt_injection_detected=raw_result.prompt_injection_detected,
        validation_status="valid",
        token_usage=raw_result.token_usage,
        cost_usd=raw_result.cost_usd,
        duration_ms=raw_result.duration_ms,
    )
    db.add(inv)
    db.flush()

    case.ai_status = "completed"
    if validated.verdict == "unsure":
        case.status = "needs_human"
    elif case.status == "open":
        case.status = "investigating"

    actor_roles = {
        str(ev.get("actor", {}).get("role")).lower()
        for ev in events
        if ev.get("actor", {}).get("role")
    }
    actions = _policy_engine.evaluate_and_apply(
        db,
        case=case,
        investigation=inv,
        recommendations=validated.recommended_actions,
        actor_roles=actor_roles,
        requested_by=f"ai:{raw_result.provider}:{raw_result.model}",
        actor_user_id=actor_user_id,
        actor_email=actor_email,
        actor_role=actor_role,
        ip_address=ip_address,
    )

    write_audit_log(
        db,
        actor_user_id=actor_user_id,
        actor_email=actor_email,
        actor_role=actor_role,
        client_id=case.client_id,
        action="ai.investigation.completed",
        target_type="investigation",
        target_id=str(inv.id),
        ip_address=ip_address,
        details={
            "case_id": str(case.id),
            "verdict": validated.verdict,
            "confidence": validated.confidence,
            "prompt_injection_detected": raw_result.prompt_injection_detected,
            "action_count": len(actions),
        },
    )
    return inv, actions
