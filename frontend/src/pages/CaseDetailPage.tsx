import React, { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { apiRequest, CaseDetail, DeadlineItem } from "../api/client";
import { LiveCountdownWidget, SectionRule } from "../components/SecurityWidgets";
import { useAuth } from "../context/AuthContext";

export function CaseDetailPage() {
  const { caseId } = useParams<{ caseId: string }>();
  const { isMsp } = useAuth();

  const [detail, setDetail] = useState<CaseDetail | null>(null);
  const [deadlines, setDeadlines] = useState<DeadlineItem[]>([]);
  const [highlightedEventId, setHighlightedEventId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [commentBody, setCommentBody] = useState("");
  const [clientVisible, setClientVisible] = useState(false);
  const [feedbackNote, setFeedbackNote] = useState("");

  const loadCase = async () => {
    if (!caseId) return;
    setLoading(true);
    setError(null);
    try {
      const [caseRes, dlRes] = await Promise.all([
        apiRequest<CaseDetail>(`/cases/${caseId}`),
        apiRequest<DeadlineItem[]>(`/cases/${caseId}/deadlines`),
      ]);
      setDetail(caseRes);
      setDeadlines(dlRes);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load case");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadCase();
  }, [caseId]);

  const jumpToEvent = (eventId: string) => {
    setHighlightedEventId(eventId);
    const el = document.getElementById(`event-${eventId}`);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  };

  const runInvestigation = async () => {
    if (!caseId) return;
    setBusy(true);
    setError(null);
    try {
      await apiRequest(`/cases/${caseId}/investigate`, { method: "POST" });
      await loadCase();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Investigation failed");
    } finally {
      setBusy(false);
    }
  };

  const patchCase = async (patch: Record<string, unknown>) => {
    if (!caseId) return;
    setBusy(true);
    setError(null);
    try {
      await apiRequest(`/cases/${caseId}`, { method: "PATCH", body: JSON.stringify(patch) });
      await loadCase();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Update failed");
    } finally {
      setBusy(false);
    }
  };

  const handleActionDecision = async (actionId: string, decision: "approve" | "reject") => {
    setBusy(true);
    setError(null);
    try {
      await apiRequest(`/actions/${actionId}/${decision}`, {
        method: "POST",
        body: JSON.stringify({ note: `${decision}d from case detail` }),
      });
      await loadCase();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Action decision failed");
    } finally {
      setBusy(false);
    }
  };

  const submitComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!caseId || !commentBody.trim()) return;
    setBusy(true);
    try {
      await apiRequest(`/cases/${caseId}/comments`, {
        method: "POST",
        body: JSON.stringify({ body: commentBody, is_client_visible: clientVisible }),
      });
      setCommentBody("");
      await loadCase();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to add comment");
    } finally {
      setBusy(false);
    }
  };

  const submitFeedback = async (decision: "agree" | "disagree") => {
    if (!caseId) return;
    setBusy(true);
    try {
      await apiRequest(`/cases/${caseId}/feedback`, {
        method: "POST",
        body: JSON.stringify({ decision, note: feedbackNote }),
      });
      setFeedbackNote("");
      await loadCase();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to record feedback");
    } finally {
      setBusy(false);
    }
  };

  if (loading && !detail) return <div className="card">Loading case details...</div>;
  if (error && !detail) return <div className="banner banner-error">{error}</div>;
  if (!detail) return <div className="card">Case not found.</div>;

  const { case: c, events, comments, feedback, investigations, actions } = detail;
  const latestInv = investigations[0] ?? null;

  return (
    <div className="form-stack">
      <div className="page-header">
        <div>
          <div className="inline-controls">
            <span className="mono">{c.case_number}</span>
            <span className={`badge badge-${c.severity}`}>{c.severity}</span>
            <span className="badge badge-medium">{c.status}</span>
          </div>
          <h1 style={{ marginTop: "0.35rem" }}>{c.title}</h1>
          <p className="page-subtitle">
            Priority {c.priority_score} | Rule: <span className="mono">{c.rule_code}</span>
          </p>
        </div>

        {isMsp && (
          <div className="inline-controls">
            <button
              type="button"
              className="btn btn-primary"
              onClick={runInvestigation}
              disabled={busy}
            >
              {busy ? "Running..." : "Run AI Investigation"}
            </button>
            <select
              aria-label="Case status"
              className="select"
              style={{ width: "auto" }}
              value={c.status}
              onChange={(e) => void patchCase({ status: e.target.value })}
              disabled={busy}
            >
              <option value="open">Open</option>
              <option value="investigating">Investigating</option>
              <option value="needs_human">Needs Human</option>
              <option value="contained">Contained</option>
              <option value="resolved">Resolved</option>
              <option value="false_positive">False Positive</option>
            </select>
            <button
              type="button"
              className="btn"
              onClick={() =>
                void patchCase({ is_potentially_reportable: !c.is_potentially_reportable })
              }
              disabled={busy}
            >
              {c.is_potentially_reportable ? "Reportable (NIS2)" : "Mark Reportable"}
            </button>
            <button
              type="button"
              className="btn"
              onClick={() => void patchCase({ gdpr_possible_breach: !c.gdpr_possible_breach })}
              disabled={busy}
            >
              {c.gdpr_possible_breach ? "GDPR Flagged" : "Flag GDPR Breach"}
            </button>
          </div>
        )}
      </div>

      {error && <div className="banner banner-error">{error}</div>}

      {c.is_potentially_reportable && deadlines.length > 0 && (
        <>
          <SectionRule label="Live Regulatory Deadlines" />
          <section className="card form-stack">
            <div className="inline-controls" style={{ justifyContent: "space-between" }}>
              <div>
                <h2 style={{ margin: 0 }}>Statutory Reporting Countdowns (Drafts Only)</h2>
                <p className="section-intro" style={{ marginBottom: 0 }}>
                  Deadlines tick live from time of awareness. Humans always review and submit.
                </p>
              </div>
              <Link to={`/reports?case_id=${c.id}`} className="btn btn-primary">
                Open Report Editor
              </Link>
            </div>
            <div className="kpi-grid">
              {deadlines.map((d) => (
                <LiveCountdownWidget key={d.report_type} label={d.label_en} dueAt={d.due_at} />
              ))}
            </div>
          </section>
        </>
      )}

      <SectionRule label="Investigation & Containment" />

      <div className="split-grid">
        <div className="form-stack">
          <section className="card form-stack">
            <h2>AI Investigation & Verified Evidence</h2>
            {!latestInv ? (
              <p>No investigation recorded yet.</p>
            ) : (
              <>
                {latestInv.prompt_injection_detected && (
                  <div className="banner banner-warn">
                    <strong>Prompt-Injection Attempt Detected & Neutralized:</strong> Adversarial
                    instructions inside log/email fields were ignored.
                  </div>
                )}
                <div className="inline-controls">
                  <span className={`badge badge-${latestInv.verdict || "unsure"}`}>
                    Verdict: {latestInv.verdict || "unsure"}
                  </span>
                  <span className="mono">
                    Confidence: {Math.round((latestInv.confidence || 0) * 100)}%
                  </span>
                  <span className="mono" style={{ color: "var(--text-muted)" }}>
                    {latestInv.provider}/{latestInv.model}
                  </span>
                </div>
                <p style={{ margin: 0 }}>{latestInv.summary}</p>

                <SectionRule label="Evidence-Linked Claims" />

                <div className="form-stack">
                  {latestInv.claims.map((claim, idx) => (
                    <div key={idx} className="banner">
                      <div>{claim.statement}</div>
                      <div className="inline-controls" style={{ marginTop: "0.45rem" }}>
                        {claim.evidence_event_ids.map((eid) => (
                          <button
                            key={eid}
                            type="button"
                            className="btn mono"
                            style={{ minHeight: "30px", fontSize: "0.75rem" }}
                            onClick={() => jumpToEvent(eid)}
                          >
                            Jump to Event {eid.slice(0, 8)}
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>

                <details>
                  <summary style={{ fontWeight: 600 }}>
                    Reasoning Steps & Read-Only Tool Trace ({latestInv.tool_trace.length} calls)
                  </summary>
                  <div className="form-stack" style={{ marginTop: "0.6rem", fontSize: "0.85rem" }}>
                    {latestInv.reasoning_steps.map((s, i) => (
                      <div key={i}>
                        <strong className="mono">{s.step}:</strong> {s.detail}
                      </div>
                    ))}
                    {latestInv.tool_trace.map((t, i) => (
                      <div key={i} className="mono" style={{ color: "var(--text-muted)" }}>
                        {t.tool}({JSON.stringify(t.args)}) -&gt; {t.returned_count} rows
                      </div>
                    ))}
                  </div>
                </details>
              </>
            )}
          </section>

          <section className="card">
            <h2>Event Timeline ({events.length})</h2>
            <p className="section-intro">
              Chronological OCSF-normalized telemetry linked to this case.
            </p>
            <div className="form-stack">
              {events.map((ev) => (
                <div
                  key={ev.id}
                  id={`event-${ev.id}`}
                  className={`banner ${highlightedEventId === ev.id ? "event-highlight" : ""}`}
                >
                  <div className="inline-controls" style={{ justifyContent: "space-between" }}>
                    <span className="mono" style={{ fontWeight: 700 }}>
                      {ev.event_type} (OCSF {ev.class_uid}, sev {ev.severity_id})
                    </span>
                    <span className="mono" style={{ fontSize: "0.78rem", color: "var(--text-muted)" }}>
                      {new Date(ev.event_time).toLocaleString()}
                    </span>
                  </div>
                  <div style={{ marginTop: "0.35rem" }}>{ev.message}</div>
                  <div
                    className="mono"
                    style={{ fontSize: "0.76rem", color: "var(--text-muted)", marginTop: "0.3rem" }}
                  >
                    ID: {ev.id} | Actor: {ev.actor_email || "-"} | Device: {ev.device_id || "-"} | IP:{" "}
                    {ev.src_ip || "-"}
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>

        <div className="form-stack">
          <section className="card form-stack">
            <h2>Response Actions (Simulated V1)</h2>
            <p className="section-intro" style={{ marginBottom: 0 }}>
              Every action is evaluated against the client&apos;s policy before execution.
            </p>
            {actions.length === 0 ? (
              <p>No containment actions recommended.</p>
            ) : (
              actions.map((act) => (
                <div key={act.id} className="banner form-stack">
                  <div className="inline-controls" style={{ justifyContent: "space-between" }}>
                    <strong className="mono">{act.action_type}</strong>
                    <span
                      className={`badge ${
                        act.status === "executed_simulated"
                          ? "badge-ok"
                          : act.status === "blocked_by_policy"
                            ? "badge-blocked"
                            : "badge-pending"
                      }`}
                    >
                      {act.status}
                    </span>
                  </div>
                  <div className="mono" style={{ fontSize: "0.82rem" }}>
                    Target: {act.target} | Policy: {act.policy_mode_snapshot} | SIMULATED
                  </div>
                  <div style={{ fontSize: "0.86rem" }}>{act.reason}</div>
                  {isMsp && act.status === "pending_approval" && (
                    <div className="inline-controls">
                      <button
                        type="button"
                        className="btn btn-primary"
                        onClick={() => void handleActionDecision(act.id, "approve")}
                        disabled={busy}
                      >
                        Approve (Simulated)
                      </button>
                      <button
                        type="button"
                        className="btn btn-danger"
                        onClick={() => void handleActionDecision(act.id, "reject")}
                        disabled={busy}
                      >
                        Reject
                      </button>
                    </div>
                  )}
                </div>
              ))
            )}
          </section>

          {isMsp && (
            <section className="card form-stack">
              <h2>Analyst Verdict Feedback</h2>
              <input
                className="input"
                value={feedbackNote}
                onChange={(e) => setFeedbackNote(e.target.value)}
                placeholder="Optional note on AI verdict accuracy..."
              />
              <div className="inline-controls">
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => void submitFeedback("agree")}
                  disabled={busy}
                >
                  Agree with AI
                </button>
                <button
                  type="button"
                  className="btn btn-danger"
                  onClick={() => void submitFeedback("disagree")}
                  disabled={busy}
                >
                  Disagree
                </button>
              </div>
              {feedback.length > 0 && (
                <div style={{ fontSize: "0.84rem", color: "var(--text-muted)" }}>
                  Recorded feedback: {feedback.map((f) => f.decision).join(", ")}
                </div>
              )}
            </section>
          )}

          <section className="card form-stack">
            <h2>Case Comments ({comments.length})</h2>
            {comments.map((cm) => (
              <div key={cm.id} className="banner">
                <div
                  className="inline-controls"
                  style={{ justifyContent: "space-between", fontSize: "0.78rem" }}
                >
                  <strong>{cm.author_email}</strong>
                  <span className="badge badge-medium">
                    {cm.is_client_visible ? "Client Visible" : "MSP Internal"}
                  </span>
                </div>
                <div style={{ marginTop: "0.3rem" }}>{cm.body}</div>
              </div>
            ))}
            <form onSubmit={submitComment} className="form-stack">
              <textarea
                className="textarea"
                style={{ minHeight: "72px" }}
                value={commentBody}
                onChange={(e) => setCommentBody(e.target.value)}
                placeholder="Add investigation note or client update..."
                required
              />
              {isMsp && (
                <label className="inline-controls" style={{ fontSize: "0.85rem" }}>
                  <input
                    type="checkbox"
                    checked={clientVisible}
                    onChange={(e) => setClientVisible(e.target.checked)}
                  />
                  Visible in Client Portal
                </label>
              )}
              <button type="submit" className="btn btn-primary" disabled={busy}>
                Post Comment
              </button>
            </form>
          </section>
        </div>
      </div>
    </div>
  );
}
