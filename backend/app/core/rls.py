from dataclasses import dataclass
from typing import Literal

from sqlalchemy import text
from sqlalchemy.orm import Session

MSP_ROLES = {"msp_admin", "msp_technician"}
CLIENT_ROLES = {"client_it_lead", "client_md"}


@dataclass(frozen=True)
class RLSContext:
    role: str | None = None
    user_id: str | None = None
    client_id: str | None = None
    msp_scope: Literal["single", "all"] = "single"

    def normalized(self) -> "RLSContext":
        if self.role in CLIENT_ROLES:
            if not self.client_id:
                raise ValueError("Client role requires client_id in RLSContext")
            return RLSContext(
                role=self.role,
                user_id=self.user_id,
                client_id=self.client_id,
                msp_scope="single",
            )
        if self.msp_scope == "all" and self.role not in MSP_ROLES:
            raise ValueError("Only MSP roles may use msp_scope='all'")
        return self


def apply_rls_context(session: Session, ctx: RLSContext) -> None:
    safe_ctx = ctx.normalized()
    session.execute(
        text(
            """
            SELECT
                set_config('app.current_role', :role, true),
                set_config('app.current_user_id', :user_id, true),
                set_config('app.current_client_id', :client_id, true),
                set_config('app.msp_scope', :msp_scope, true)
            """
        ),
        {
            "role": safe_ctx.role or "",
            "user_id": safe_ctx.user_id or "",
            "client_id": safe_ctx.client_id or "",
            "msp_scope": safe_ctx.msp_scope,
        },
    )
