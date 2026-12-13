import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { apiRequest, CaseSummary, ClientItem } from "../api/client";
import { SectionRule } from "../components/SecurityWidgets";

export function QueuePage() {
  const navigate = useNavigate();
  const [cases, setCases] = useState<CaseSummary[]>([]);
  const [clients, setClients] = useState<ClientItem[]>([]);
  const [clientId, setClientId] = useState("");
  const [severity, setSeverity] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void apiRequest<ClientItem[]>("/clients")
      .then(setClients)
      .catch(() => {});
  }, []);

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      setError(null);
      try {
        const params = new URLSearchParams();
        if (clientId) params.set("client_id", clientId);
        if (severity) params.set("severity", severity);
        if (statusFilter) params.set("status", statusFilter);
        const qs = params.toString();
        const res = await apiRequest<CaseSummary[]>(`/cases${qs ? `?${qs}` : ""}`);
        setCases(res);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load incident queue");
      } finally {
        setLoading(false);
      }
    };
    void load();
  }, [clientId, severity, statusFilter]);

  const clientName = (id: string) => clients.find((c) => c.id === id)?.name || id.slice(0, 8);

  return (
    <div className="form-stack">
      <div className="page-header">
        <div>
          <h1>Incident Queue</h1>
          <p className="page-subtitle">
            Unified queue sorted by priority score (severity, business impact, and NIS2 scope).
            Click any row to inspect evidence and approve actions.
          </p>
        </div>
      </div>

      <section className="card inline-controls">
        <div style={{ minWidth: "200px" }}>
          <label htmlFor="filter-client" className="field-label">
            Client
          </label>
          <select
            id="filter-client"
            className="select"
            value={clientId}
            onChange={(e) => setClientId(e.target.value)}
          >
            <option value="">All accessible clients</option>
            {clients.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>

        <div style={{ minWidth: "160px" }}>
          <label htmlFor="filter-severity" className="field-label">
            Severity
          </label>
          <select
            id="filter-severity"
            className="select"
            value={severity}
            onChange={(e) => setSeverity(e.target.value)}
          >
            <option value="">All severities</option>
            <option value="critical">Critical</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </select>
        </div>

        <div style={{ minWidth: "170px" }}>
          <label htmlFor="filter-status" className="field-label">
            Status
          </label>
          <select
            id="filter-status"
            className="select"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="">All statuses</option>
            <option value="open">Open</option>
            <option value="investigating">Investigating</option>
            <option value="needs_human">Needs Human</option>
            <option value="contained">Contained</option>
            <option value="resolved">Resolved</option>
          </select>
        </div>
      </section>

      <SectionRule label={`Cases (${cases.length})`} />

      {error && <div className="banner banner-error">{error}</div>}

      <section className="card">
        {loading ? (
          <p>Loading incident queue...</p>
        ) : cases.length === 0 ? (
          <p>No cases match the current filters. Try clearing a filter above.</p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Case</th>
                  <th>Client</th>
                  <th>Title & Target</th>
                  <th>Priority</th>
                  <th>Severity</th>
                  <th>Status</th>
                  <th>AI Status</th>
                </tr>
              </thead>
              <tbody>
                {cases.map((c) => (
                  <tr
                    key={c.id}
                    className="clickable-row"
                    onClick={() => navigate(`/cases/${c.id}`)}
                  >
                    <td className="mono">{c.case_number}</td>
                    <td>{clientName(c.client_id)}</td>
                    <td>
                      <strong>{c.title}</strong>
                      <div style={{ fontSize: "0.8rem", color: "var(--text-muted)" }}>
                        {c.primary_actor || c.primary_device || c.rule_code}
                      </div>
                    </td>
                    <td>
                      <div className="priority-meter mono">
                        <span>{c.priority_score}</span>
                        <span className="priority-track" aria-hidden="true">
                          <span
                            className="priority-fill"
                            style={{
                              display: "block",
                              width: `${Math.min(100, c.priority_score)}%`,
                            }}
                          />
                        </span>
                      </div>
                    </td>
                    <td>
                      <span className={`badge badge-${c.severity}`}>{c.severity}</span>
                    </td>
                    <td>{c.status}</td>
                    <td className="mono">{c.ai_status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
