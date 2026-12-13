from typing import Any
from uuid import UUID

from app.modules.ai_agent.schemas import InvestigationOutput


class EvidenceValidationError(ValueError):
    """Raised when AI output cites missing, fabricated, or out-of-scope event IDs."""


def validate_investigation_output(
    raw_output: dict[str, Any], allowed_event_ids: set[UUID]
) -> InvestigationOutput:
    parsed = InvestigationOutput.model_validate(raw_output)

    for item in parsed.timeline:
        if item.event_id not in allowed_event_ids:
            raise EvidenceValidationError(
                f"Timeline references unverified event_id: {item.event_id}"
            )

    for claim in parsed.claims:
        for ev_id in claim.evidence_event_ids:
            if ev_id not in allowed_event_ids:
                raise EvidenceValidationError(
                    f"Claim references unverified event_id: {ev_id}"
                )

    for action in parsed.recommended_actions:
        for ev_id in action.evidence_event_ids:
            if ev_id not in allowed_event_ids:
                raise EvidenceValidationError(
                    f"Recommended action references unverified event_id: {ev_id}"
                )

    return parsed
