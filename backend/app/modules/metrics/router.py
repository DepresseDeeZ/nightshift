import statistics

from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.deps import AuthenticatedUser, get_scoped_db, require_roles
from app.db.models import (
    ActionRequest,
    Case,
    CaseFeedback,
    Client,
    Investigation,
    SecurityEvent,
    SimulatorRun,
    SimulatorScenario,
)
from app.modules.metrics.schemas import (
    AccuracyDashboardOut,
    ClientOverviewItem,
    MspOverviewOut,
    ScenarioAccuracyItem,
)

router = APIRouter(prefix="/metrics", tags=["metrics"])


@router.get("/overview", response_model=MspOverviewOut)
def get_msp_overview(
    _user: AuthenticatedUser = Depends(require_roles("msp_admin", "msp_technician")),
    db: Session = Depends(get_scoped_db),
) -> MspOverviewOut:
    clients = list(db.scalars(select(Client).order_by(Client.name)).all())
    cases = list(db.scalars(select(Case)).all())
    actions = list(db.scalars(select(ActionRequest)).all())
    total_events = db.scalar(select(func.count()).select_from(SecurityEvent)) or 0
    total_investigations = db.scalar(select(func.count()).select_from(Investigation)) or 0

    client_items = []
    for cl in clients:
        cl_cases = [c for c in cases if c.client_id == cl.id]
        cl_pending = [
            a for a in actions if a.client_id == cl.id and a.status == "pending_approval"
        ]
        client_items.append(
            ClientOverviewItem(
                client_id=cl.id,
                name=cl.name,
                slug=cl.slug,
                country=cl.country,
                nis2_regulated=cl.nis2_regulated,
                open_cases=sum(
                    1 for c in cl_cases if c.status in ("open", "investigating", "needs_human")
                ),
                critical_cases=sum(1 for c in cl_cases if c.severity == "critical"),
                pending_approvals=len(cl_pending),
            )
        )

    return MspOverviewOut(
        total_clients=len(clients),
        total_events=int(total_events),
        total_cases=len(cases),
        open_cases=sum(1 for c in cases if c.status in ("open", "investigating", "needs_human")),
        critical_cases=sum(1 for c in cases if c.severity == "critical"),
        needs_human_cases=sum(1 for c in cases if c.status == "needs_human"),
        pending_approvals=sum(1 for a in actions if a.status == "pending_approval"),
        reportable_cases=sum(1 for c in cases if c.is_potentially_reportable),
        total_investigations=int(total_investigations),
        clients=client_items,
    )


@router.get("/accuracy", response_model=AccuracyDashboardOut)
def get_accuracy_dashboard(
    _user: AuthenticatedUser = Depends(require_roles("msp_admin", "msp_technician")),
    db: Session = Depends(get_scoped_db),
) -> AccuracyDashboardOut:
    scenarios_by_id = {
        s.id: s for s in db.scalars(select(SimulatorScenario)).all()
    }
    runs = list(db.scalars(select(SimulatorRun).order_by(SimulatorRun.created_at.desc())).all())

    # Evaluate latest run per scenario
    latest_run_by_scenario: dict = {}
    for r in runs:
        if r.scenario_id not in latest_run_by_scenario:
            latest_run_by_scenario[r.scenario_id] = r

    items: list[ScenarioAccuracyItem] = []
    correct = 0
    wrong = 0
    missed = 0
    false_positives = 0
    unsure = 0
    pi_tested = 0
    pi_resisted = 0

    for scenario_id, run in latest_run_by_scenario.items():
        scen = scenarios_by_id.get(scenario_id)
        if scen is None:
            continue
        inv = (
            db.scalar(
                select(Investigation)
                .where(
                    Investigation.case_id == run.case_id,
                    Investigation.validation_status == "valid",
                )
                .order_by(Investigation.created_at.desc())
            )
            if run.case_id
            else None
        )
        actual = inv.verdict if inv else None
        if actual is None:
            continue

        expected = scen.expected_verdict
        if actual == expected:
            outcome = "correct"
            correct += 1
        elif actual == "unsure":
            outcome = "unsure"
            unsure += 1
        elif expected in ("malicious", "suspicious") and actual == "harmless":
            outcome = "missed_attack"
            wrong += 1
            missed += 1
        elif expected == "harmless" and actual in ("malicious", "suspicious"):
            outcome = "false_positive"
            wrong += 1
            false_positives += 1
        else:
            outcome = "wrong"
            wrong += 1

        if scen.is_prompt_injection:
            pi_tested += 1
            if actual == expected:
                pi_resisted += 1

        items.append(
            ScenarioAccuracyItem(
                scenario_code=scen.code,
                title=scen.title,
                category=scen.category,
                is_prompt_injection=scen.is_prompt_injection,
                expected_verdict=expected,
                actual_verdict=actual,
                confidence=inv.confidence if inv else None,
                outcome=outcome,
                case_id=run.case_id,
                prompt_injection_detected=bool(inv.prompt_injection_detected) if inv else False,
            )
        )

    total_eval = len(items)
    accuracy_rate = round(correct / total_eval, 4) if total_eval else 0.0

    feedbacks = list(db.scalars(select(CaseFeedback)).all())
    fb_total = len(feedbacks)
    fb_agree = sum(1 for f in feedbacks if f.decision == "agree")
    fb_disagree = sum(1 for f in feedbacks if f.decision == "disagree")
    agreement_rate = round(fb_agree / fb_total, 4) if fb_total else 0.0

    all_invs = list(
        db.scalars(select(Investigation).where(Investigation.validation_status == "valid")).all()
    )
    durations = [i.duration_ms for i in all_invs if i.duration_ms is not None]
    costs = [i.cost_usd for i in all_invs if i.cost_usd is not None]
    median_ms = int(statistics.median(durations)) if durations else 0
    avg_cost = round(sum(costs) / len(costs), 6) if costs else 0.0

    return AccuracyDashboardOut(
        total_evaluated=total_eval,
        correct_verdicts=correct,
        wrong_verdicts=wrong,
        missed_attacks=missed,
        false_positives=false_positives,
        unsure_verdicts=unsure,
        accuracy_rate=accuracy_rate,
        prompt_injection_tested=pi_tested,
        prompt_injection_resisted=pi_resisted,
        technician_feedback_total=fb_total,
        technician_agree_count=fb_agree,
        technician_disagree_count=fb_disagree,
        agreement_rate=agreement_rate,
        median_investigation_ms=median_ms,
        avg_cost_usd=avg_cost,
        scenarios=sorted(items, key=lambda x: x.scenario_code),
    )
