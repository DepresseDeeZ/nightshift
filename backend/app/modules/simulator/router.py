from datetime import datetime
from uuid import UUID

from fastapi import APIRouter, Depends, Request, status
from pydantic import BaseModel, ConfigDict
from sqlalchemy.orm import Session

from app.core.deps import AuthenticatedUser, get_request_ip, get_scoped_db, require_roles
from app.modules.simulator.service import ensure_scenarios_seeded, run_simulator

router = APIRouter(prefix="/simulator", tags=["simulator"])


class ScenarioOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    code: str
    title: str
    description: str
    category: str
    expected_verdict: str
    expected_actions: list[str]
    is_prompt_injection: bool
    created_at: datetime


class SimulatorRunRequest(BaseModel):
    scenario_codes: list[str] | None = None


class SimulatorRunOut(BaseModel):
    run_id: UUID
    scenario_code: str
    client_id: UUID
    event_ids: list[UUID]
    case_id: UUID | None


@router.get("/scenarios", response_model=list[ScenarioOut])
def list_scenarios(
    _user: AuthenticatedUser = Depends(require_roles("msp_admin", "msp_technician")),
    db: Session = Depends(get_scoped_db),
):
    return ensure_scenarios_seeded(db)


@router.post("/run", response_model=list[SimulatorRunOut], status_code=status.HTTP_201_CREATED)
def trigger_simulator(
    payload: SimulatorRunRequest,
    request: Request,
    user: AuthenticatedUser = Depends(require_roles("msp_admin", "msp_technician")),
    db: Session = Depends(get_scoped_db),
) -> list[dict]:
    return run_simulator(
        db,
        scenario_codes=payload.scenario_codes,
        actor_user_id=user.id,
        actor_email=user.email,
        actor_role=user.role,
        ip_address=get_request_ip(request),
    )
