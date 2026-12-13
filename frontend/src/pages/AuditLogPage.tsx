import { useEffect, useState } from "react";
import { apiRequest, AuditLogItem } from "@/api/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { InteractiveLogsTable } from "@/components/InteractiveLogsTable";
import { ErrorBanner } from "@/components/SecurityWidgets";

export function AuditLogPage() {
  const [logs, setLogs] = useState<AuditLogItem[]>([]);
  const [actionFilter, setActionFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadLogs = () => {
    setLoading(true);
    setError("");
    const qs = actionFilter.trim()
      ? `?action=${encodeURIComponent(actionFilter.trim())}`
      : "";
    apiRequest<AuditLogItem[]>(`/audit-logs${qs}`)
      .then(setLogs)
      .catch((err) => setError(err instanceof Error ? err.message : "Failed to load audit log"))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadLogs();
  }, [actionFilter]);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            Immutable Audit Log
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Append-only trail of logins, MFA checks, policy updates, approvals, and report exports.
            Updates and deletes are blocked at the PostgreSQL trigger level.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Input
            type="search"
            placeholder="Filter by action (login, policy, report)..."
            value={actionFilter}
            onChange={(e) => setActionFilter(e.target.value)}
            aria-label="Filter audit logs by action"
            className="w-64 text-xs"
          />
          <Button variant="default" onClick={loadLogs} disabled={loading}>
            Refresh
          </Button>
        </div>
      </div>

      {error ? <ErrorBanner message={error} onRetry={loadLogs} /> : null}

      {loading ? (
        <div className="rounded-lg border border-border bg-card p-8 text-xs text-muted-foreground">
          Loading audit entries...
        </div>
      ) : (
        <InteractiveLogsTable
          emptyText="No audit entries match this filter."
          rows={logs.map((row) => ({
            id: row.id,
            timestamp: row.created_at,
            level: row.outcome === "success" || row.outcome === "ok" ? "success" : "error",
            source: row.actor_email || "system",
            summary: `${row.action} on ${row.target_type}${
              row.target_id ? `:${row.target_id.slice(0, 8)}` : ""
            }`,
            status: row.outcome,
            meta: [
              { label: "Role", value: row.actor_role || "service" },
              {
                label: "Target",
                value: `${row.target_type}${row.target_id ? `:${row.target_id}` : ""}`,
              },
              { label: "Action", value: row.action },
            ],
            payload: row.details,
          }))}
        />
      )}
    </div>
  );
}
