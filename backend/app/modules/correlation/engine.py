from datetime import UTC, datetime, timedelta
from uuid import UUID

from sqlalchemy import select, text
from sqlalchemy.orm import Session

from app.db.models import Case, CaseEvent, Client, SecurityEvent

SEVERITY_RANK = {"low": 1, "medium": 2, "high": 3, "critical": 4}
SEVERITY_BASE = {"low": 25, "medium": 55, "high": 80, "critical": 95}


def _compute_priority_score(severity: str, business_impact: int, nis2_regulated: bool) -> int:
    base = SEVERITY_BASE[severity]
    nis2_bonus = 10 if nis2_regulated else 0
    return min(100, int(base * 0.65 + business_impact * 0.35) + nis2_bonus)


def _classify_event(event: SecurityEvent) -> tuple[str, str, str, str, int]:
    """Return (correlation_key, rule_code, title, severity, business_impact)."""
    actor = event.actor_email or "unknown-user"
    device = event.device_id or "unknown-device"
    file_count = int(event.resource.get("file_count", 0) or 0)
    is_external_forward = bool(
        event.resource.get("external_forward") or event.resource.get("hidden_rule")
    )

    if event.event_type in ("sign_in", "mfa_prompt", "mailbox_rule") and (
        event.severity_id >= 4 or is_external_forward
    ):
        return (
            f"ato:{actor}",
            "rule_ato_chain",
            f"Suspected account takeover: {actor}",
            "critical",
            90,
        )

    if event.event_type == "endpoint_alert" and event.severity_id >= 4:
        return (
            f"malware:{device}",
            "rule_endpoint_malware",
            f"Endpoint malware detection on {device}",
            "critical",
            85,
        )

    if event.event_type == "file_access" and (event.severity_id >= 4 or file_count >= 100):
        return (
            f"mass_download:{actor}",
            "rule_mass_download",
            f"Mass file download by {actor}",
            "high",
            80,
        )

    # Fallback triage rule so lower-severity or benign look-alikes still enter the queue
    if event.event_type == "sign_in" and event.severity_id == 3:
        return (
            f"ato:{actor}",
            "rule_ato_chain",
            f"Unusual sign-in activity: {actor}",
            "medium",
            60,
        )

    severity = "medium" if event.severity_id == 3 else "low"
    impact = 50 if severity == "medium" else 25
    target = event.actor_email or event.device_id or "environment"
    return (
        f"triage:{event.event_type}:{target}",
        "rule_triage_event",
        f"{event.event_type.replace('_', ' ').title()} alert for {target}",
        severity,
        impact,
    )


def correlate_events_for_client(
    db: Session, *, client_id: UUID, events: list[SecurityEvent]
) -> list[Case]:
    if not events:
        return []

    client = db.get(Client, client_id)
    nis2_regulated = bool(client.nis2_regulated) if client else False
    touched_cases: dict[UUID, Case] = {}
    cutoff = datetime.now(UTC) - timedelta(hours=6)

    for event in sorted(events, key=lambda e: e.event_time):
        corr_key, rule_code, title, severity, impact = _classify_event(event)

        existing = db.scalar(
            select(Case)
            .where(
                Case.client_id == client_id,
                Case.correlation_key == corr_key,
                Case.status.in_(("open", "investigating", "needs_human")),
                Case.last_event_at >= cutoff,
            )
            .order_by(Case.last_event_at.desc())
        )
        if existing is None and event.actor_email and rule_code != "rule_triage_event":
            existing = db.scalar(
                select(Case)
                .where(
                    Case.client_id == client_id,
                    Case.primary_actor == event.actor_email,
                    Case.rule_code != "rule_triage_event",
                    Case.status.in_(("open", "investigating", "needs_human")),
                    Case.last_event_at >= cutoff,
                )
                .order_by(Case.last_event_at.desc())
            )

        if existing is None:
            seq_val = db.execute(text("SELECT nextval('case_number_seq')")).scalar_one()
            case_number = f"NS-2026-{int(seq_val):04d}"
            priority_score = _compute_priority_score(severity, impact, nis2_regulated)
            case = Case(
                client_id=client_id,
                case_number=case_number,
                title=title,
                summary=event.message,
                correlation_key=corr_key,
                rule_code=rule_code,
                severity=severity,
                business_impact=impact,
                priority_score=priority_score,
                status="open",
                ai_status="pending",
                primary_actor=event.actor_email,
                primary_device=event.device_id,
                first_event_at=event.event_time,
                last_event_at=event.event_time,
            )
            db.add(case)
            db.flush()
        else:
            case = existing
            if SEVERITY_RANK[severity] > SEVERITY_RANK[case.severity]:
                case.severity = severity
                case.title = title
                case.rule_code = rule_code
            case.business_impact = max(case.business_impact, impact)
            case.priority_score = _compute_priority_score(
                case.severity, case.business_impact, nis2_regulated
            )
            if event.event_time < case.first_event_at:
                case.first_event_at = event.event_time
            if event.event_time > case.last_event_at:
                case.last_event_at = event.event_time
            if not case.primary_actor and event.actor_email:
                case.primary_actor = event.actor_email
            if not case.primary_device and event.device_id:
                case.primary_device = event.device_id

        already_linked = db.scalar(
            select(CaseEvent).where(
                CaseEvent.case_id == case.id,
                CaseEvent.event_id == event.id,
            )
        )
        if already_linked is None:
            db.add(CaseEvent(client_id=client_id, case_id=case.id, event_id=event.id))

        touched_cases[case.id] = case

    db.flush()
    return list(touched_cases.values())
