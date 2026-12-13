export interface UserProfile {
  id: string;
  email: string;
  full_name: string;
  role: "msp_admin" | "msp_technician" | "client_it_lead" | "client_md";
  client_id: string | null;
  mfa_enabled: boolean;
}

export interface LoginResponse {
  mfa_required: boolean;
  mfa_token: string | null;
  access_token: string | null;
  refresh_token: string | null;
  user: UserProfile | null;
}

export interface ClientItem {
  id: string;
  name: string;
  slug: string;
  industry: string;
  country: string;
  protected_user_count: number;
  nis2_regulated: boolean;
  is_active: boolean;
  created_at: string;
}

export interface ClientPolicy {
  id: string;
  client_id: string;
  action_type: "end_sessions" | "block_signin" | "disable_mail_rule" | "isolate_device";
  mode: "forbidden" | "needs_approval" | "automatic";
  protected_targets: Record<string, unknown>;
  updated_at: string;
}

export interface SecurityEvent {
  id: string;
  client_id: string;
  external_event_id: string;
  source_provider: string;
  ocsf_version: string;
  category_uid: number;
  class_uid: number;
  event_type: string;
  severity_id: number;
  event_time: string;
  message: string;
  actor_email: string | null;
  device_id: string | null;
  src_ip: string | null;
  resource: Record<string, unknown>;
}

export interface CaseSummary {
  id: string;
  client_id: string;
  case_number: string;
  title: string;
  summary: string;
  rule_code: string;
  severity: "low" | "medium" | "high" | "critical";
  business_impact: number;
  priority_score: number;
  status: string;
  ai_status: string;
  primary_actor: string | null;
  primary_device: string | null;
  is_potentially_reportable: boolean;
  awareness_at: string | null;
  gdpr_possible_breach: boolean;
  first_event_at: string;
  last_event_at: string;
}

export interface Investigation {
  id: string;
  case_id: string;
  provider: string;
  model: string;
  verdict: string | null;
  confidence: number | null;
  summary: string;
  timeline: Array<{ timestamp: string; event_id: string; summary: string }>;
  claims: Array<{ statement: string; evidence_event_ids: string[] }>;
  recommended_actions: Array<{
    action_type: string;
    target: string;
    reason: string;
    evidence_event_ids: string[];
  }>;
  reasoning_steps: Array<{ step: string; detail: string }>;
  tool_trace: Array<{ tool: string; args: Record<string, unknown>; returned_count: number }>;
  prompt_injection_detected: boolean;
  validation_status: string;
  validation_error: string | null;
  cost_usd: number;
  duration_ms: number;
  created_at: string;
}

export interface ActionRequestItem {
  id: string;
  client_id: string;
  case_id: string;
  action_type: string;
  target: string;
  reason: string;
  evidence_event_ids: string[];
  policy_mode_snapshot: string;
  status: string;
  is_simulated: boolean;
  requested_by: string;
  decision_note: string | null;
  decided_at: string | null;
  executed_at: string | null;
  execution_result: Record<string, unknown>;
  created_at: string;
}

export interface CaseComment {
  id: string;
  case_id: string;
  author_email: string;
  body: string;
  is_client_visible: boolean;
  created_at: string;
}

export interface CaseFeedback {
  id: string;
  case_id: string;
  decision: "agree" | "disagree";
  corrected_verdict: string | null;
  note: string;
  created_at: string;
}

export interface CaseDetail {
  case: CaseSummary;
  events: SecurityEvent[];
  comments: CaseComment[];
  feedback: CaseFeedback[];
  investigations: Investigation[];
  actions: ActionRequestItem[];
}

export interface DeadlineItem {
  report_type: string;
  label_de: string;
  label_en: string;
  due_at: string;
  remaining_seconds: number;
  is_overdue: boolean;
}

export interface IncidentReport {
  id: string;
  client_id: string;
  case_id: string;
  report_type: string;
  language: "de" | "en";
  status: string;
  is_draft: boolean;
  due_at: string | null;
  title: string;
  content_markdown: string;
  exported_at: string | null;
  updated_at: string;
}

export interface PortalIncident {
  case_id: string;
  case_number: string;
  client_id: string;
  title: string;
  plain_summary: string;
  severity: string;
  status: string;
  is_potentially_reportable: boolean;
  gdpr_possible_breach: boolean;
  actions_executed: number;
  actions_pending: number;
  client_comment_count: number;
  last_event_at: string;
}

export interface MonthlySummary {
  client_id: string;
  client_name: string;
  period_month: string;
  total_incidents: number;
  critical_or_high: number;
  contained_or_resolved: number;
  reportable_incidents: number;
  actions_executed_simulated: number;
  signoff: {
    id: string;
    signed_off_email: string | null;
    signed_off_at: string | null;
    note: string;
  } | null;
}

export interface AuditLogItem {
  id: string;
  actor_email: string | null;
  actor_role: string | null;
  client_id: string | null;
  action: string;
  target_type: string;
  target_id: string | null;
  outcome: string;
  details: Record<string, unknown>;
  created_at: string;
}

export interface MspOverview {
  total_clients: number;
  total_events: number;
  total_cases: number;
  open_cases: number;
  critical_cases: number;
  needs_human_cases: number;
  pending_approvals: number;
  reportable_cases: number;
  total_investigations: number;
  clients: Array<{
    client_id: string;
    name: string;
    slug: string;
    country: string;
    nis2_regulated: boolean;
    open_cases: number;
    critical_cases: number;
    pending_approvals: number;
  }>;
}

export interface AccuracyDashboard {
  total_evaluated: number;
  correct_verdicts: number;
  wrong_verdicts: number;
  missed_attacks: number;
  false_positives: number;
  unsure_verdicts: number;
  accuracy_rate: number;
  prompt_injection_tested: number;
  prompt_injection_resisted: number;
  technician_feedback_total: number;
  technician_agree_count: number;
  technician_disagree_count: number;
  agreement_rate: number;
  median_investigation_ms: number;
  avg_cost_usd: number;
  scenarios: Array<{
    scenario_code: string;
    title: string;
    category: string;
    is_prompt_injection: boolean;
    expected_verdict: string;
    actual_verdict: string | null;
    confidence: number | null;
    outcome: string;
    case_id: string | null;
    prompt_injection_detected: boolean;
  }>;
}

export interface ConnectorItem {
  id: string;
  client_id: string;
  provider: string;
  display_name: string;
  mode: "dry_run" | "live";
  tenant_id: string;
  azure_client_id: string;
  has_client_secret: boolean;
  scopes: string[];
  enabled: boolean;
  last_synced_at: string | null;
  last_sync_status: string;
  last_sync_error: string | null;
  last_event_cursor: string | null;
  total_events_ingested: number;
  created_at: string;
  updated_at: string;
}

export interface ConnectorTestResult {
  ok: boolean;
  mode: string;
  message: string;
  endpoints: Record<string, string>;
}

export interface ConnectorSyncResult {
  connector_id: string;
  mode: string;
  fetched_count: number;
  ingested_count: number;
  duplicate_count: number;
  case_ids: string[];
  investigated_case_ids: string[];
  synced_at: string;
}

const TOKEN_KEY = "nightshift_access_token";
const REFRESH_KEY = "nightshift_refresh_token";
const USER_KEY = "nightshift_user";
const API_BASE = (import.meta.env.VITE_API_BASE_URL || "").replace(/\/+$/, "");

export function getStoredTokens() {
  return {
    accessToken: localStorage.getItem(TOKEN_KEY),
    refreshToken: localStorage.getItem(REFRESH_KEY),
  };
}

export function setStoredSession(accessToken: string, refreshToken: string, user: UserProfile) {
  localStorage.setItem(TOKEN_KEY, accessToken);
  localStorage.setItem(REFRESH_KEY, refreshToken);
  localStorage.setItem(USER_KEY, JSON.stringify(user));
}

export function clearStoredSession() {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(REFRESH_KEY);
  localStorage.removeItem(USER_KEY);
}

export function getStoredUser(): UserProfile | null {
  const raw = localStorage.getItem(USER_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as UserProfile;
  } catch {
    return null;
  }
}

async function tryRefresh(): Promise<string | null> {
  const { refreshToken } = getStoredTokens();
  if (!refreshToken) return null;
  const resp = await fetch(`${API_BASE}/api/v1/auth/refresh`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ refresh_token: refreshToken }),
  });
  if (!resp.ok) {
    clearStoredSession();
    return null;
  }
  const data = (await resp.json()) as LoginResponse;
  if (data.access_token && data.refresh_token && data.user) {
    setStoredSession(data.access_token, data.refresh_token, data.user);
    return data.access_token;
  }
  return null;
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {},
  retryOn401 = true,
): Promise<T> {
  const { accessToken } = getStoredTokens();
  const headers = new Headers(options.headers || {});
  if (!headers.has("Content-Type") && options.body) {
    headers.set("Content-Type", "application/json");
  }
  if (accessToken) {
    headers.set("Authorization", `Bearer ${accessToken}`);
  }

  const resp = await fetch(`${API_BASE}/api/v1${path}`, { ...options, headers });
  if (resp.status === 401 && retryOn401 && !path.startsWith("/auth/login")) {
    const refreshed = await tryRefresh();
    if (refreshed) {
      return apiRequest<T>(path, options, false);
    }
  }

  if (!resp.ok) {
    const contentType = resp.headers.get("content-type") || "";
    if (contentType.includes("text/html")) {
      throw new Error(
        "Backend API is not connected yet. Set VITE_API_BASE_URL in Netlify environment variables to your Render backend URL."
      );
    }
    let message = `Request failed (${resp.status})`;
    try {
      const errBody = await resp.json();
      if (typeof errBody.detail === "string") {
        message = errBody.detail;
      } else if (Array.isArray(errBody.detail) && errBody.detail[0]?.msg) {
        message = errBody.detail[0].msg;
      }
    } catch {
      // keep default status message
    }
    throw new Error(message);
  }

  if (resp.status === 204) {
    return undefined as T;
  }
  return (await resp.json()) as T;
}
