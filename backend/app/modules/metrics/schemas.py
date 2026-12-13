from uuid import UUID

from pydantic import BaseModel


class ClientOverviewItem(BaseModel):
    client_id: UUID
    name: str
    slug: str
    country: str
    nis2_regulated: bool
    open_cases: int
    critical_cases: int
    pending_approvals: int


class MspOverviewOut(BaseModel):
    total_clients: int
    total_events: int
    total_cases: int
    open_cases: int
    critical_cases: int
    needs_human_cases: int
    pending_approvals: int
    reportable_cases: int
    total_investigations: int
    clients: list[ClientOverviewItem]


class ScenarioAccuracyItem(BaseModel):
    scenario_code: str
    title: str
    category: str
    is_prompt_injection: bool
    expected_verdict: str
    actual_verdict: str | None
    confidence: float | None
    outcome: str
    case_id: UUID | None
    prompt_injection_detected: bool


class AccuracyDashboardOut(BaseModel):
    total_evaluated: int
    correct_verdicts: int
    wrong_verdicts: int
    missed_attacks: int
    false_positives: int
    unsure_verdicts: int
    accuracy_rate: float
    prompt_injection_tested: int
    prompt_injection_resisted: int
    technician_feedback_total: int
    technician_agree_count: int
    technician_disagree_count: int
    agreement_rate: float
    median_investigation_ms: int
    avg_cost_usd: float
    scenarios: list[ScenarioAccuracyItem]
