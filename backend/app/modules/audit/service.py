import json
from typing import Any
from uuid import UUID

from sqlalchemy import text
from sqlalchemy.orm import Session


def write_audit_log(
    db: Session,
    *,
    actor_user_id: UUID | None,
    actor_email: str | None,
    actor_role: str | None,
    client_id: UUID | None,
    action: str,
    target_type: str,
    target_id: str | None = None,
    outcome: str = "success",
    ip_address: str | None = None,
    details: dict[str, Any] | None = None,
) -> UUID:
    row = db.execute(
        text(
            """
            SELECT fn_write_audit_log(
                CAST(:actor_user_id AS uuid),
                :actor_email,
                :actor_role,
                CAST(:client_id AS uuid),
                :action,
                :target_type,
                :target_id,
                :outcome,
                :ip_address,
                CAST(:details AS jsonb)
            ) AS id
            """
        ),
        {
            "actor_user_id": str(actor_user_id) if actor_user_id else None,
            "actor_email": actor_email,
            "actor_role": actor_role,
            "client_id": str(client_id) if client_id else None,
            "action": action,
            "target_type": target_type,
            "target_id": target_id,
            "outcome": outcome,
            "ip_address": ip_address,
            "details": json.dumps(details or {}),
        },
    ).one()
    return row.id
