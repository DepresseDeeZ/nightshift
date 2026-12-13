import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ActionRequestItem, apiRequest } from "../api/client";
import { SectionRule } from "../components/SecurityWidgets";

const STATUS_TABS = [
  { value: "pending_approval", label: "Pending Approval" },
  { value: "executed_simulated", label: "Executed (Simulated)" },
  { value: "blocked_by_policy", label: "Blocked by Policy" },
  { value: "rejected", label: "Rejected" },
  { value: "", label: "All Actions" },
];

export function ApprovalsPage() {
  const [items, setItems] = useState<ActionRequestItem[]>([]);
  const [statusFilter, setStatusFilter] = useState("pending_approval");
  const [noteById, setNoteById] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = statusFilter ? `?status=${encodeURIComponent(statusFilter)}` : "";
      const res = await apiRequest<ActionRequestItem[]>(`/approvals${qs}`);
      setItems(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load approvals");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, [statusFilter]);

  const decide = async (id: string, decision: "approve" | "reject") => {
    setError(null);
    try {
      await apiRequest(`/actions/${id}/${decision}`, {
        method: "POST",
        body: JSON.stringify({ note: noteById[id] || "" }),
      });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to process decision");
    }
  };

  return (
    <div className="form-stack">
      <div className="page-header">
        <div>
          <h1>Action Approvals Queue</h1>
          <p className="page-subtitle">
            AI never executes changes directly. All V1 response actions are simulated and require
            human approval by default.
          </p>
        </div>
      </div>

      <div className="pill-tabs" role="tablist" aria-label="Filter action status">
        {STATUS_TABS.map((tab) => (
          <button
            key={tab.value || "all"}
            type="button"
            className={`pill-tab ${statusFilter === tab.value ? "active" : ""}`}
            onClick={() => setStatusFilter(tab.value)}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <SectionRule label={`Actions (${items.length})`} />

      {error && <div className="banner banner-error">{error}</div>}

      <section className="card">
        {loading ? (
          <p>Loading actions...</p>
        ) : items.length === 0 ? (
          <p>No action requests in this status.</p>
        ) : (
          <div className="form-stack">
            {items.map((act) => (
              <div key={act.id} className="banner form-stack">
                <div className="inline-controls" style={{ justifyContent: "space-between" }}>
                  <div className="inline-controls">
                    <strong className="mono">{act.action_type}</strong>
                    <span className="mono">{act.target}</span>
                    <span className="badge badge-medium">SIMULATED</span>
                  </div>
                  <Link to={`/cases/${act.case_id}`} className="btn">
                    View Case
                  </Link>
                </div>
                <div>{act.reason}</div>
                <div className="mono" style={{ fontSize: "0.78rem", color: "var(--text-muted)" }}>
                  Policy: {act.policy_mode_snapshot} | Status: {act.status} | Requested by:{" "}
                  {act.requested_by}
                </div>
                {act.status === "pending_approval" && (
                  <div className="inline-controls">
                    <input
                      className="input"
                      style={{ maxWidth: "320px" }}
                      placeholder="Decision note (optional)"
                      value={noteById[act.id] || ""}
                      onChange={(e) =>
                        setNoteById((prev) => ({ ...prev, [act.id]: e.target.value }))
                      }
                    />
                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={() => void decide(act.id, "approve")}
                    >
                      Approve (Simulated)
                    </button>
                    <button
                      type="button"
                      className="btn btn-danger"
                      onClick={() => void decide(act.id, "reject")}
                    >
                      Reject
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
