import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ActionRequestItem, apiRequest } from "../api/client";
import { Layout } from "../components/Layout";
import { KpiCell, KpiStrip, StatusDot } from "../components/SecurityWidgets";

const APPROVAL_TABS = [
  { key: "pending", label: "Pending" },
  { key: "executed", label: "Executed" },
  { key: "rejected", label: "Rejected" },
  { key: "", label: "All" },
];

export function ApprovalsPage() {
  const navigate = useNavigate();
  const [items, setItems] = useState<ActionRequestItem[]>([]);
  const [statusFilter, setStatusFilter] = useState("pending");
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ kind: "success" | "error"; text: string } | null>(null);

  const loadApprovals = async () => {
    try {
      const qs = statusFilter ? `?status=${encodeURIComponent(statusFilter)}` : "";
      const res = await apiRequest<ActionRequestItem[]>(`/approvals${qs}`);
      setItems(res);
    } catch (err) {
      setBanner({
        kind: "error",
        text: err instanceof Error ? err.message : "Failed to load approvals",
      });
    }
  };

  useEffect(() => {
    loadApprovals();
  }, [statusFilter]);

  const decide = async (id: string, action: "approve" | "reject") => {
    setBusyId(id);
    setBanner(null);
    try {
      await apiRequest(`/actions/${id}/${action}`, {
        method: "POST",
        body: JSON.stringify({ note: notes[id] || `${action}d in Approval Queue` }),
      });
      setBanner({ kind: "success", text: `Containment action ${action}d.` });
      await loadApprovals();
    } catch (err) {
      setBanner({
        kind: "error",
        text: err instanceof Error ? err.message : `Failed to ${action} action`,
      });
    } finally {
      setBusyId(null);
    }
  };

  const pendingCount = items.filter((i) => i.status === "pending").length;
  const executedCount = items.filter((i) => i.status === "executed" || i.status === "approved").length;

  return (
    <Layout>
      <div className="page-header">
        <div>
          <h1 className="page-title">Containment Approvals</h1>
          <p className="page-subtitle">
            Human-in-the-loop gate for identity, endpoint, and mail-rule containment actions.
          </p>
        </div>
      </div>

      {banner ? <div className={`banner ${banner.kind}`}>{banner.text}</div> : null}

      <div className="underline-tabs" role="tablist" aria-label="Approval status tabs">
        {APPROVAL_TABS.map((t) => (
          <button
            key={t.key || "all"}
            type="button"
            role="tab"
            aria-selected={statusFilter === t.key}
            className={`underline-tab ${statusFilter === t.key ? "active" : ""}`}
            onClick={() => setStatusFilter(t.key)}
          >
            {t.label}
          </button>
        ))}
      </div>

      <KpiStrip>
        <KpiCell label="Visible Requests" value={items.length} sub="Current filter scope" />
        <KpiCell
          label="Pending Gate"
          value={pendingCount}
          deltaTone={pendingCount > 0 ? "negative" : "positive"}
          delta={pendingCount > 0 ? "Action req" : "Clear"}
          sub="Awaiting technician sign-off"
        />
        <KpiCell
          label="Executed / Approved"
          value={executedCount}
          deltaTone="positive"
          sub="Simulated or live containment"
        />
      </KpiStrip>

      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        {items.length === 0 ? (
          <div className="card">
            <p className="muted" style={{ margin: 0 }}>
              No action requests in this status.
            </p>
          </div>
        ) : (
          items.map((item) => (
            <div key={item.id} className="card">
              <div className="card-header">
                <div>
                  <div className="card-title">
                    {item.action_type} · <span className="mono">{item.target}</span>
                  </div>
                  <div className="card-subtitle">
                    Policy: {item.policy_mode_snapshot} · Requested by {item.requested_by} ·{" "}
                    {new Date(item.created_at).toLocaleString()}
                  </div>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  {item.is_simulated ? <span className="badge">Simulated</span> : null}
                  <StatusDot
                    tone={
                      item.status === "pending"
                        ? "amber"
                        : item.status === "rejected"
                        ? "red"
                        : "emerald"
                    }
                    label={item.status}
                  />
                </div>
              </div>

              <p style={{ margin: "0 0 10px" }}>{item.reason}</p>
              <div className="mono subtle" style={{ fontSize: 11.5, marginBottom: 12 }}>
                Evidence IDs: {item.evidence_event_ids.join(", ") || "none"}
              </div>

              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => navigate(`/cases/${item.case_id}`)}
                >
                  Inspect Case
                </button>
                {item.status === "pending" ? (
                  <>
                    <input
                      className="input"
                      style={{ flex: 1, minWidth: 200 }}
                      placeholder="Decision note..."
                      value={notes[item.id] || ""}
                      onChange={(e) =>
                        setNotes((prev) => ({ ...prev, [item.id]: e.target.value }))
                      }
                    />
                    <button
                      type="button"
                      className="btn btn-danger btn-sm"
                      disabled={busyId === item.id}
                      onClick={() => decide(item.id, "reject")}
                    >
                      Reject
                    </button>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      disabled={busyId === item.id}
                      onClick={() => decide(item.id, "approve")}
                    >
                      Approve
                    </button>
                  </>
                ) : item.decision_note ? (
                  <span className="muted" style={{ fontSize: 12 }}>
                    Note: {item.decision_note}
                  </span>
                ) : null}
              </div>
            </div>
          ))
        )}
      </div>
    </Layout>
  );
}
