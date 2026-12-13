import { useEffect, useState } from "react";
import { apiRequest, AuditLogItem } from "../api/client";
import { SectionRule } from "../components/SecurityWidgets";

export function AuditLogPage() {
  const [logs, setLogs] = useState<AuditLogItem[]>([]);
  const [actionFilter, setActionFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = actionFilter ? `?action=${encodeURIComponent(actionFilter)}` : "";
      const res = await apiRequest<AuditLogItem[]>(`/audit-logs${qs}`);
      setLogs(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load audit logs");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  return (
    <div className="form-stack">
      <div className="page-header">
        <div>
          <h1>Append-Only Audit Log</h1>
          <p className="page-subtitle">
            Tamper-evident database trail of logins, MFA checks, investigations, approvals, and
            exports. Updates and deletes are blocked at the PostgreSQL trigger level.
          </p>
        </div>
        <div className="inline-controls">
          <input
            aria-label="Filter by action name"
            className="input"
            style={{ width: "260px" }}
            placeholder="Exact action (e.g. auth.login.success)"
            value={actionFilter}
            onChange={(e) => setActionFilter(e.target.value)}
          />
          <button type="button" className="btn btn-primary" onClick={() => void load()}>
            Apply Filter
          </button>
        </div>
      </div>

      <SectionRule label={`Events (${logs.length})`} />

      {error && <div className="banner banner-error">{error}</div>}

      <section className="card">
        {loading ? (
          <p>Loading audit trail...</p>
        ) : logs.length === 0 ? (
          <p>No audit events found.</p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Time</th>
                  <th>Actor</th>
                  <th>Action</th>
                  <th>Target</th>
                  <th>Outcome</th>
                  <th>Details</th>
                </tr>
              </thead>
              <tbody>
                {logs.map((item) => (
                  <tr key={item.id}>
                    <td className="mono" style={{ fontSize: "0.78rem" }}>
                      {new Date(item.created_at).toLocaleString()}
                    </td>
                    <td>
                      <div>{item.actor_email || "system"}</div>
                      <div
                        className="mono"
                        style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}
                      >
                        {item.actor_role || "-"}
                      </div>
                    </td>
                    <td className="mono">{item.action}</td>
                    <td className="mono" style={{ fontSize: "0.8rem" }}>
                      {item.target_type}:{item.target_id || "-"}
                    </td>
                    <td>
                      <span
                        className={`badge ${
                          item.outcome === "success" ? "badge-ok" : "badge-critical"
                        }`}
                      >
                        {item.outcome}
                      </span>
                    </td>
                    <td className="mono" style={{ fontSize: "0.75rem" }}>
                      {JSON.stringify(item.details)}
                    </td>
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
