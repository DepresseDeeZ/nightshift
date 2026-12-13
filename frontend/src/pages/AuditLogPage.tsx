import { useEffect, useState } from "react";
import { apiRequest, AuditLogItem } from "../api/client";
import { Layout } from "../components/Layout";
import { StatusDot } from "../components/SecurityWidgets";

export function AuditLogPage() {
  const [logs, setLogs] = useState<AuditLogItem[]>([]);
  const [actionFilter, setActionFilter] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    const qs = actionFilter.trim()
      ? `?action=${encodeURIComponent(actionFilter.trim())}`
      : "";
    apiRequest<AuditLogItem[]>(`/audit-logs${qs}`)
      .then(setLogs)
      .catch((err) => setError(err instanceof Error ? err.message : "Failed to load audit log"));
  }, [actionFilter]);

  return (
    <Layout>
      <div className="page-header">
        <div>
          <h1 className="page-title">Immutable Audit Log</h1>
          <p className="page-subtitle">
            Append-only trail of logins, MFA challenges, policy edits, approvals, and NIS2 exports.
          </p>
        </div>
        <div className="page-actions">
          <input
            type="search"
            className="input"
            placeholder="Filter by action (e.g. login, policy)..."
            value={actionFilter}
            onChange={(e) => setActionFilter(e.target.value)}
            aria-label="Filter audit logs by action"
          />
        </div>
      </div>

      {error ? <div className="banner error">{error}</div> : null}

      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Timestamp</th>
              <th>Actor</th>
              <th>Action</th>
              <th>Target</th>
              <th>Outcome</th>
              <th>Details</th>
            </tr>
          </thead>
          <tbody>
            {logs.map((row) => (
              <tr key={row.id}>
                <td className="mono subtle" style={{ fontSize: 12 }}>
                  {new Date(row.created_at).toLocaleString()}
                </td>
                <td>
                  <div>{row.actor_email || "system"}</div>
                  <div className="mono subtle" style={{ fontSize: 11 }}>
                    {row.actor_role || "service"}
                  </div>
                </td>
                <td className="mono" style={{ fontSize: 12 }}>
                  {row.action}
                </td>
                <td className="mono" style={{ fontSize: 12 }}>
                  {row.target_type}
                  {row.target_id ? `:${row.target_id.slice(0, 8)}` : ""}
                </td>
                <td>
                  <StatusDot
                    tone={row.outcome === "success" || row.outcome === "ok" ? "emerald" : "red"}
                    label={row.outcome}
                  />
                </td>
                <td className="mono subtle" style={{ fontSize: 11, maxWidth: 320 }}>
                  {JSON.stringify(row.details)}
                </td>
              </tr>
            ))}
            {logs.length === 0 ? (
              <tr>
                <td colSpan={6} className="muted" style={{ textAlign: "center", padding: 24 }}>
                  No audit entries match this filter.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </Layout>
  );
}
