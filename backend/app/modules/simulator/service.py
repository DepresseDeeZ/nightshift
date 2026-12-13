from uuid import UUID

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db.models import Client, SimulatorRun, SimulatorScenario
from app.modules.audit.service import write_audit_log
from app.modules.ingestion.service import ingest_events
from app.modules.simulator.scenarios import (
    SCENARIOS,
    build_events_for_scenario,
    scenario_by_code,
    serialize_scenario_metadata,
)


def ensure_scenarios_seeded(db: Session) -> list[SimulatorScenario]:
    existing_by_code = {
        row.code: row for row in db.scalars(select(SimulatorScenario)).all()
    }
    created_or_existing: list[SimulatorScenario] = []
    for s in SCENARIOS:
        row = existing_by_code.get(s.code)
        if row is None:
            row = SimulatorScenario(**serialize_scenario_metadata(s))
            db.add(row)
            db.flush()
        created_or_existing.append(row)
    return created_or_existing


def run_simulator(
    db: Session,
    *,
    scenario_codes: list[str] | None,
    actor_user_id: UUID,
    actor_email: str,
    actor_role: str,
    ip_address: str | None,
) -> list[dict]:
    scenarios = ensure_scenarios_seeded(db)
    by_code = {s.code: s for s in scenarios}
    target_codes = scenario_codes or [s.code for s in SCENARIOS]

    clients_by_slug = {c.slug: c for c in db.scalars(select(Client)).all()}
    results: list[dict] = []

    for code in target_codes:
        if code not in by_code:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Unknown simulator scenario: {code}",
            )
        defn = scenario_by_code(code)
        client = clients_by_slug.get(defn.client_slug)
        if client is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Target demo client '{defn.client_slug}' not found",
            )

        raw_events = build_events_for_scenario(code, client_id=client.id)
        ingest_resp = ingest_events(
            db,
            raw_events=raw_events,
            actor_user_id=actor_user_id,
            actor_email=actor_email,
            actor_role=actor_role,
            ip_address=ip_address,
        )
        case_id = ingest_resp.case_ids[0] if ingest_resp.case_ids else None
        sim_run = SimulatorRun(
            scenario_id=by_code[code].id,
            client_id=client.id,
            event_ids=[str(eid) for eid in ingest_resp.event_ids],
            case_id=case_id,
        )
        db.add(sim_run)
        db.flush()

        results.append(
            {
                "run_id": sim_run.id,
                "scenario_code": code,
                "client_id": client.id,
                "event_ids": ingest_resp.event_ids,
                "case_id": case_id,
            }
        )

    write_audit_log(
        db,
        actor_user_id=actor_user_id,
        actor_email=actor_email,
        actor_role=actor_role,
        client_id=None,
        action="simulator.run",
        target_type="simulator",
        target_id=target_codes[0] if len(target_codes) == 1 else f"batch:{len(results)}",
        ip_address=ip_address,
        details={"run_count": len(results), "scenarios": target_codes},
    )
    return results
