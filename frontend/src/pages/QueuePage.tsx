import { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { apiRequest, CaseSummary, ClientItem } from "../api/client";
import { Layout } from "../components/Layout";
import {
  ClientAvatar,
  KpiCell,
  KpiStrip,
  StatusDot,
} from "../components/SecurityWidgets";

const STATUS_TABS = [
  { key: "", label: "All Cases" },
  { key: "open", label: "Open" },
  { key: "investigating", label: "Investigating" },
  { key: "needs_human", label: "Needs Human" },
  { key: "contained", label: "Contained" },
  { key: "closed", label: "Closed" },
];

export function QueuePage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const [cases, setCases] = useState<CaseSummary[]>([]);
  const [clients, setClients] = useState<ClientItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const clientId = searchParams.get("client_id") || "";
  const severity = searchParams.get("severity") || "";
  const status = searchParams.get("status") || "";
  const query = searchParams.get("q") || "";

  const updateParam = (key: string, value: string) => {
    const next = new URLSearchParams(searchParams);
    if (value) next.set(key, value);
    else next.delete(key);
    setSearchParams(next);
  };

  useEffect(() => {
    apiRequest<ClientItem[]>("/clients")
      .then(setClients)
      .catch(() => {});
  }, []);

  useEffect(() => {
    setLoading(true);
    setError("");
    const qs = new URLSearchParams();
    if (clientId) qs.set("client_id", clientId);
    if (severity) qs.set("severity", severity);
    if (status) qs.set("status", status);
    const suffix = qs.toString() ? `?${qs.toString()}` : "";

    apiRequest<CaseSummary[]>(`/cases${suffix}`)
      .then(setCases)
      .catch((err) => setError(err instanceof Error ? err.message : "Failed to load queue"))
      .finally(() => setLoading(false));
  }, [clientId, severity, status]);

  const clientMap = useMemo(() => {
    const m = new Map<string, ClientItem>();
    clients.forEach((c) => m.set(c.id, c));
    return m;
  }, [clients]);

  const visibleCases = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return cases;
    return cases.filter((c) => {
      const clientName = clientMap.get(c.client_id)?.name.toLowerCase() || "";
      return (
        c.title.toLowerCase().includes(q) ||
        c.case_number.toLowerCase().includes(q) ||
        c.rule_code.toLowerCase().includes(q) ||
        (c.primary_actor || "").toLowerCase().includes(q) ||
        clientName.includes(q)
      );
    });
  }, [cases, query, clientMap]);

  const criticalCount = visibleCases.filter((c) => c.severity === "critical").length;
  const needsHumanCount = visibleCases.filter((c) => c.status === "needs_human").length;
  const reportableCount = visibleCases.filter((c) => c.is_potentially_reportable).length;

  return (
    <Layout>
      <div className="page-header">
        <div>
          <h1 className="page-title">Triage Queue</h1>
          <p className="page-subtitle">
            Priority-scored cases correlated from OCSF telemetry across managed tenants.
          </p>
        </div>
        <div className="page-actions">
          <select
            className="select"
            value={clientId}
            onChange={(e) => updateParam("client_id", e.target.value)}
            aria-label="Filter by tenant"
          >
            <option value="">All tenants</option>
            {clients.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>

          <select
            className="select"
            value={severity}
            onChange={(e) => updateParam("severity", e.target.value)}
            aria-label="Filter by severity"
          >
            <option value="">All severities</option>
            <option value="critical">Critical</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </select>

          <input
            type="search"
            className="input"
            placeholder="Filter title, actor, rule..."
            value={query}
            onChange={(e) => updateParam("q", e.target.value)}
            aria-label="Filter visible cases"
          />
        </div>
      </div>

      <div className="underline-tabs" role="tablist" aria-label="Case status filter">
        {STATUS_TABS.map((t) => (
          <button
            key={t.key || "all"}
            type="button"
            role="tab"
            aria-selected={status === t.key}
            className={`underline-tab ${status === t.key ? "active" : ""}`}
            onClick={() => updateParam("status", t.key)}
          >
            {t.label}
          </button>
        ))}
      </div>

      <KpiStrip>
        <KpiCell label="Matching Cases" value={visibleCases.length} sub="Current filter scope" />
        <KpiCell
          label="Critical"
          value={criticalCount}
          deltaTone={criticalCount > 0 ? "negative" : "positive"}
          delta={criticalCount > 0 ? "Immediate" : "Clear"}
          sub="Severity level 4"
        />
        <KpiCell
          label="Needs Human"
          value={needsHumanCount}
          sub="Escalated by AI guardrail"
        />
        <KpiCell
          label="NIS2 Reportable"
          value={reportableCount}
          sub="24h/72h clock active"
        />
      </KpiStrip>

      {error ? <div className="banner error">{error}</div> : null}

      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Case</th>
              <th>Tenant</th>
              <th>Severity</th>
              <th>Status</th>
              <th>AI Status</th>
              <th>Priority</th>
              <th>Last Event</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={7} className="muted" style={{ padding: 24, textAlign: "center" }}>
                  Loading cases...
                </td>
              </tr>
            ) : visibleCases.length === 0 ? (
              <tr>
                <td colSpan={7} className="muted" style={{ padding: 24, textAlign: "center" }}>
                  No cases match the active filters.
                </td>
              </tr>
            ) : (
              visibleCases.map((c) => {
                const tenantName = clientMap.get(c.client_id)?.name || "Tenant";
                return (
                  <tr
                    key={c.id}
                    className="clickable-row"
                    onClick={() => navigate(`/cases/${c.id}`)}
                  >
                    <td>
                      <div style={{ fontWeight: 600 }}>{c.title}</div>
                      <div className="subtle mono" style={{ fontSize: 11 }}>
                        {c.case_number} · {c.primary_actor || c.rule_code}
                      </div>
                    </td>
                    <td>
                      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        <ClientAvatar name={tenantName} />
                        <span>{tenantName}</span>
                      </div>
                    </td>
                    <td>
                      <span className={`badge ${c.severity}`}>{c.severity}</span>
                    </td>
                    <td>
                      <StatusDot
                        tone={
                          c.status === "needs_human"
                            ? "amber"
                            : c.status === "contained" || c.status === "closed"
                            ? "emerald"
                            : "violet"
                        }
                        label={c.status}
                      />
                    </td>
                    <td className="mono">{c.ai_status}</td>
                    <td className="mono">{c.priority_score}</td>
                    <td className="mono subtle" style={{ fontSize: 12 }}>
                      {new Date(c.last_event_at).toLocaleString()}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </Layout>
  );
}
