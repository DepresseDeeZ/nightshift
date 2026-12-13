from datetime import UTC, datetime
from typing import Any
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db.models import ActionRequest, Case, ClientActionPolicy, Investigation
from app.modules.ai_agent.schemas import RecommendedActionItem
from app.modules.audit.service import write_audit_log


class SimulatedActionExecutor:
    """V1 simulated containment executor; never touches external client systems."""

    @staticmethod
    def execute(action_type: str, target: str, case_number: str) -> dict[str, Any]:
        return {
            "simulated": True,
            "action_type": action_type,
            "target": target,
            "case_number": case_number,
            "reversible": True,
            "executed_at": datetime.now(UTC).isoformat(),
            "message": f"SIMULATED: executed '{action_type}' on '{target}' for {case_number}.",
        }


def _is_protected_target(
    target: str,
    protected_targets: dict[str, Any],
    actor_roles: set[str],
) -> bool:
    target_lower = target.lower()
    protected_emails = {
        str(e).lower() for e in (protected_targets.get("emails") or [])
    }
    protected_devices = {
        str(d).lower() for d in (protected_targets.get("devices") or [])
    }
    vip_roles = {str(r).lower() for r in (protected_targets.get("vip_roles") or [])}

    if target_lower in protected_emails or target_lower in protected_devices:
        return True
    if actor_roles & vip_roles:
        return True
    return False


class PolicyEngine:
    """Deterministic rule-based policy engine governing all response actions."""

    def evaluate_and_apply(
        self,
        db: Session,
        *,
        case: Case,
        investigation: Investigation,
        recommendations: list[RecommendedActionItem],
        actor_roles: set[str],
        requested_by: str,
        actor_user_id: UUID | None,
        actor_email: str | None,
        actor_role: str | None,
        ip_address: str | None,
    ) -> list[ActionRequest]:
        created: list[ActionRequest] = []
        now = datetime.now(UTC)

        for rec in recommendations:
            policy = db.scalar(
                select(ClientActionPolicy).where(
                    ClientActionPolicy.client_id == case.client_id,
                    ClientActionPolicy.action_type == rec.action_type,
                )
            )
            mode = policy.mode if policy else "needs_approval"
            protected_targets = policy.protected_targets if policy else {}
            protected_hit = _is_protected_target(rec.target, protected_targets, actor_roles)

            if mode == "forbidden":
                action_status = "blocked_by_policy"
                execution_result: dict[str, Any] = {
                    "simulated": True,
                    "blocked": True,
                    "reason": f"Client policy forbids '{rec.action_type}'.",
                }
                executed_at = None
                audit_action = "action.blocked_by_policy"
            elif mode == "automatic" and not protected_hit:
                action_status = "executed_simulated"
                execution_result = SimulatedActionExecutor.execute(
                    rec.action_type, rec.target, case.case_number
                )
                executed_at = now
                if case.status in ("open", "investigating"):
                    case.status = "contained"
                audit_action = "action.executed_simulated"
            else:
                action_status = "pending_approval"
                execution_result = (
                    {
                        "simulated": True,
                        "downgraded_from_automatic": True,
                        "reason": (
                            "Target matches protected VIP/target list; human approval required."
                        ),
                    }
                    if mode == "automatic" and protected_hit
                    else {}
                )
                executed_at = None
                audit_action = "action.pending_approval"

            req = ActionRequest(
                client_id=case.client_id,
                case_id=case.id,
                investigation_id=investigation.id,
                action_type=rec.action_type,
                target=rec.target,
                reason=rec.reason,
                evidence_event_ids=[str(eid) for eid in rec.evidence_event_ids],
                policy_mode_snapshot=mode,
                status=action_status,
                is_simulated=True,
                requested_by=requested_by,
                executed_at=executed_at,
                execution_result=execution_result,
            )
            db.add(req)
            db.flush()
            created.append(req)

            write_audit_log(
                db,
                actor_user_id=actor_user_id,
                actor_email=actor_email,
                actor_role=actor_role,
                client_id=case.client_id,
                action=audit_action,
                target_type="action_request",
                target_id=str(req.id),
                ip_address=ip_address,
                details={
                    "case_id": str(case.id),
                    "action_type": rec.action_type,
                    "target": rec.target,
                    "policy_mode": mode,
                    "protected_target_hit": protected_hit,
                    "is_simulated": True,
                },
            )

        return created
