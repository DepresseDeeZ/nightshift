import { FormEvent, useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { apiRequest, CaseDetail, DeadlineItem } from "../api/client";
import { Layout } from "../components/Layout";
import {
  LiveCountdownWidget,
  SectionRule,
  StatusDot,
} from "../components/SecurityWidgets";

type DetailTab = "overview" | "events" | "actions" | "notes";

export function CaseDetailPage() {
  const { caseId } = useParams<{ caseId: string }>();
  const navigate = useNavigate();

  const [detail, setDetail] = useState<CaseDetail | null>(null);
  const [deadlines, setDeadlines] = useState<DeadlineItem[]>([]);
  const [tab, setTab] = useState<DetailTab>("overview");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [banner, setBanner] = useState<{ kind: "success" | "error"; text: string } | null>(null);

  const [commentBody, setCommentBody] = useState("");
  const [commentVisible, setCommentVisible] = useState(false);
  const [feedbackNote, setFeedbackNote] = useState("");
  const [correctedVerdict, setCorrectedVerdict] = useState("");
  const [actionNotes, setActionNotes] = useState<Record<string, string>>({});

  const loadAll = async () => {
    if (!caseId) return;
    setLoading(true);
    try {
      const [caseRes, dlRes] = await Promise.all([
        apiRequest<CaseDetail>(`/cases/${caseId}`),
        apiRequest<DeadlineItem[]>(`/cases/${caseId}/deadlines`).catch(() => []),
      ]);
      setDetail(caseRes);
      setDeadlines(dlRes);
    } catch (err) {
      setBanner({
        kind: "error",
        text: err instanceof Error ? err.message : "Failed to load case detail",
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, [caseId]);

  const runInvestigation = async () => {
    if (!caseId) return;
    setBusy(true);
    setBanner(null);
    try {
      await apiRequest(`/cases/${caseId}/investigate`, { method: "POST" });
      setBanner({ kind: "success", text: "AI investigation completed." });
      await loadAll();
    } catch (err) {
      setBanner({
        kind: "error",
        text: err instanceof Error ? err.message : "Investigation failed",
      });
    } finally {
      setBusy(false);
    }
  };

  const updateStatus = async (newStatus: string) => {
    if (!caseId) return;
    setBusy(true);
    try {
      await apiRequest(`/cases/${caseId}`, {
        method: "PATCH",
        body: JSON.stringify({ status: newStatus }),
      });
      await loadAll();
    } catch (err) {
      setBanner({
        kind: "error",
        text: err instanceof Error ? err.message : "Failed to update status",
      });
    } finally {
      setBusy(false);
    }
  };

  const draftNis2 = async (reportType: string, language: "de" | "en") => {
    if (!caseId) return;
    setBusy(true);
    try {
      await apiRequest(`/cases/${caseId}/reports/draft`, {
        method: "POST",
        body: JSON.stringify({ report_type: reportType, language }),
      });
      navigate("/reports");
    } catch (err) {
      setBanner({
        kind: "error",
        text: err instanceof Error ? err.message : "Failed to draft NIS2 report",
      });
    } finally {
      setBusy(false);
    }
  };

  const decideAction = async (actionId: string, decision: "approve" | "reject") => {
    setBusy(true);
    setBanner(null);
    try {
      await apiRequest(`/actions/${actionId}/${decision}`, {
        method: "POST",
        body: JSON.stringify({ note: actionNotes[actionId] || `${decision}d via Case Detail` }),
      });
      setBanner({ kind: "success", text: `Action ${decision}d.` });
      await loadAll();
    } catch (err) {
      setBanner({
        kind: "error",
        text: err instanceof Error ? err.message : `Action ${decision} failed`,
      });
    } finally {
      setBusy(false);
    }
  };

  const submitComment = async (e: FormEvent) => {
    e.preventDefault();
    if (!caseId || !commentBody.trim()) return;
    setBusy(true);
    try {
      await apiRequest(`/cases/${caseId}/comments`, {
        method: "POST",
        body: JSON.stringify({
          body: commentBody.trim(),
          is_client_visible: commentVisible,
        }),
      });
      setCommentBody("");
      await loadAll();
    } catch (err) {
      setBanner({
        kind: "error",
        text: err instanceof Error ? err.message : "Failed to post comment",
      });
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
        body: JSON.stringify({
          decision,
          corrected_verdict: decision === "disagree" ? correctedVerdict || null : null,
          note: feedbackNote.trim(),
        }),
      });
      setFeedbackNote("");
      setBanner({ kind: "success", text: "Technician feedback recorded." });
      await loadAll();
    } catch (err) {
      setBanner({
        kind: "error",
        text: err instanceof Error ? err.message : "Failed to submit feedback",
      });
    } finally {
      setBusy(false);
    }
  };

  const c = detail?.case;
  const latestInv = detail?.investigations[0];

  return (
    <Layout>
      <div className="page-header">
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
            <button type="button" className="btn btn-sm" onClick={() => navigate("/queue")}>
              Back to Queue
            </button>
            {c ? <span className={`badge ${c.severity}`}>{c.severity}</span> : null}
            {c ? <span className="badge mono">{c.case_number}</span> : null}
            {c?.is_potentially_reportable ? (
              <span className="badge violet">NIS2 Reportable</span>
            ) : null}
          </div>
          <h1 className="page-title">{c ? c.title : loading ? "Loading case..." : "Case"}</h1>
          <p className="page-subtitle">
            {c
              ? `Actor: ${c.primary_actor || "n/a"} · Device: ${c.primary_device || "n/a"} · Priority ${c.priority_score}`
              : ""}
          </p>
        </div>

        {c ? (
          <div className="page-actions">
            <select
              className="select"
              value={c.status}
              onChange={(e) => updateStatus(e.target.value)}
              disabled={busy}
              aria-label="Case status"
            >
              <option value="open">open</option>
              <option value="investigating">investigating</option>
              <option value="needs_human">needs_human</option>
              <option value="contained">contained</option>
              <option value="closed">closed</option>
            </select>
            <button
              type="button"
              className="btn"
              onClick={() => draftNis2("early_warning_24h", "de")}
              disabled={busy}
            >
              Draft 24h NIS2 (DE)
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={runInvestigation}
              disabled={busy}
            >
              {busy ? "Working..." : "Run AI Investigation"}
            </button>
          </div>
        ) : null}
      </div>

      {banner ? <div className={`banner ${banner.kind}`}>{banner.text}</div> : null}

      {deadlines.length > 0 ? (
        <div className="kpi-grid">
          {deadlines.map((dl) => (
            <LiveCountdownWidget
              key={dl.report_type}
              dueAt={dl.due_at}
              label={`${dl.label_en} (${dl.report_type})`}
            />
          ))}
        </div>
      ) : null}

      <div className="underline-tabs" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={tab === "overview"}
          className={`underline-tab ${tab === "overview" ? "active" : ""}`}
          onClick={() => setTab("overview")}
        >
          Investigation & Evidence
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "events"}
          className={`underline-tab ${tab === "events" ? "active" : ""}`}
          onClick={() => setTab("events")}
        >
          OCSF Events <span className="tab-count">{detail?.events.length ?? 0}</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "actions"}
          className={`underline-tab ${tab === "actions" ? "active" : ""}`}
          onClick={() => setTab("actions")}
        >
          Containment Actions <span className="tab-count">{detail?.actions.length ?? 0}</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "notes"}
          className={`underline-tab ${tab === "notes" ? "active" : ""}`}
          onClick={() => setTab("notes")}
        >
          Notes & Feedback{" "}
          <span className="tab-count">
            {(detail?.comments.length ?? 0) + (detail?.feedback.length ?? 0)}
          </span>
        </button>
      </div>

      {detail && tab === "overview" ? (
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          {latestInv ? (
            <>
              <div className="card">
                <div className="card-header">
                  <div>
                    <h2 className="card-title">
                      AI Verdict: {latestInv.verdict || "pending"}{" "}
                      {latestInv.confidence !== null
                        ? `(${Math.round(latestInv.confidence * 100)}% confidence)`
                        : ""}
                    </h2>
                    <p className="card-subtitle">
                      {latestInv.provider} / {latestInv.model} · {latestInv.duration_ms}ms · $
                      {latestInv.cost_usd.toFixed(4)}
                    </p>
                  </div>
                  <div style={{ display: "flex", gap: 8 }}>
                    {latestInv.prompt_injection_detected ? (
                      <span className="badge critical">Prompt Injection Blocked</span>
                    ) : null}
                    <span
                      className={`badge ${
                        latestInv.validation_status === "valid" ? "verified" : "amber"
                      }`}
                    >
                      {latestInv.validation_status}
                    </span>
                  </div>
                </div>
                <p style={{ margin: 0 }}>{latestInv.summary}</p>
              </div>

              <div className="grid-2">
                <div className="card">
                  <div className="card-header">
                    <h3 className="card-title">Grounded Claims</h3>
                  </div>
                  <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                    {latestInv.claims.map((cl, i) => (
                      <div
                        key={i}
                        style={{
                          paddingBottom: 10,
                          borderBottom: "1px solid var(--border-hairline)",
                        }}
                      >
                        <div>{cl.statement}</div>
                        <div className="mono subtle" style={{ fontSize: 11, marginTop: 4 }}>
                          Evidence IDs: {cl.evidence_event_ids.join(", ") || "none"}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="card">
                  <div className="card-header">
                    <h3 className="card-title">Reconstructed Timeline</h3>
                  </div>
                  <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                    {latestInv.timeline.map((t, i) => (
                      <div
                        key={i}
                        style={{
                          paddingBottom: 10,
                          borderBottom: "1px solid var(--border-hairline)",
                        }}
                      >
                        <div className="mono subtle" style={{ fontSize: 11 }}>
                          {t.timestamp} · {t.event_id}
                        </div>
                        <div>{t.summary}</div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div className="grid-2">
                <div className="card">
                  <div className="card-header">
                    <h3 className="card-title">Reasoning Steps</h3>
                  </div>
                  <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                    {latestInv.reasoning_steps.map((r, i) => (
                      <div key={i} className="code-block">
                        <strong>{r.step}:</strong> {r.detail}
                      </div>
                    ))}
                  </div>
                </div>

                <div className="card">
                  <div className="card-header">
                    <h3 className="card-title">Tool Trace</h3>
                  </div>
                  <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                    {latestInv.tool_trace.map((tr, i) => (
                      <div key={i} className="code-block">
                        {tr.tool}({JSON.stringify(tr.args)}) returned {tr.returned_count} rows
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </>
          ) : (
            <div className="card">
              <p className="muted" style={{ margin: 0 }}>
                No AI investigation run yet. Click "Run AI Investigation" above to analyze events.
              </p>
            </div>
          )}
        </div>
      ) : null}

      {detail && tab === "events" ? (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Time</th>
                <th>Provider</th>
                <th>Type</th>
                <th>Actor / IP</th>
                <th>Message</th>
              </tr>
            </thead>
            <tbody>
              {detail.events.map((ev) => (
                <tr key={ev.id}>
                  <td className="mono" style={{ fontSize: 12 }}>
                    {new Date(ev.event_time).toLocaleString()}
                  </td>
                  <td>
                    <span className="badge">{ev.source_provider}</span>
                  </td>
                  <td className="mono" style={{ fontSize: 12 }}>
                    {ev.event_type}
                  </td>
                  <td className="mono" style={{ fontSize: 12 }}>
                    {ev.actor_email || ev.src_ip || ev.device_id || "n/a"}
                  </td>
                  <td>{ev.message}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}

      {detail && tab === "actions" ? (
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          {detail.actions.length === 0 ? (
            <div className="card">
              <p className="muted" style={{ margin: 0 }}>
                No containment actions requested for this case.
              </p>
            </div>
          ) : (
            detail.actions.map((act) => (
              <div key={act.id} className="card">
                <div className="card-header">
                  <div>
                    <div className="card-title">
                      {act.action_type} on <span className="mono">{act.target}</span>
                    </div>
                    <div className="card-subtitle">
                      Policy snapshot: {act.policy_mode_snapshot} · Requested by {act.requested_by}
                    </div>
                  </div>
                  <StatusDot
                    tone={
                      act.status === "executed" || act.status === "approved"
                        ? "emerald"
                        : act.status === "rejected"
                        ? "red"
                        : "amber"
                    }
                    label={act.status}
                  />
                </div>
                <p style={{ margin: "0 0 12px" }}>{act.reason}</p>
                {act.status === "pending" ? (
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                    <input
                      className="input"
                      style={{ flex: 1, minWidth: 220 }}
                      placeholder="Decision note..."
                      value={actionNotes[act.id] || ""}
                      onChange={(e) =>
                        setActionNotes((prev) => ({ ...prev, [act.id]: e.target.value }))
                      }
                    />
                    <button
                      type="button"
                      className="btn btn-danger"
                      onClick={() => decideAction(act.id, "reject")}
                      disabled={busy}
                    >
                      Reject
                    </button>
                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={() => decideAction(act.id, "approve")}
                      disabled={busy}
                    >
                      Approve
                    </button>
                  </div>
                ) : null}
              </div>
            ))
          )}
        </div>
      ) : null}

      {detail && tab === "notes" ? (
        <div className="grid-2">
          <div className="card">
            <div className="card-header">
              <h3 className="card-title">Case Comments</h3>
            </div>
            <form onSubmit={submitComment} style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <textarea
                className="textarea"
                placeholder="Add triage note or client update..."
                value={commentBody}
                onChange={(e) => setCommentBody(e.target.value)}
                required
              />
              <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12.5 }}>
                <input
                  type="checkbox"
                  checked={commentVisible}
                  onChange={(e) => setCommentVisible(e.target.checked)}
                />
                Visible in Client Portal
              </label>
              <button type="submit" className="btn btn-primary" disabled={busy}>
                Post Comment
              </button>
            </form>

            <SectionRule label="History" />
            <div style={{ display: "flex", flexDirection: "column", gap: 10, marginTop: 10 }}>
              {detail.comments.map((cm) => (
                <div key={cm.id} className="code-block">
                  <div className="subtle" style={{ marginBottom: 4 }}>
                    {cm.author_email} · {cm.is_client_visible ? "Client-visible" : "Internal"} ·{" "}
                    {new Date(cm.created_at).toLocaleString()}
                  </div>
                  <div>{cm.body}</div>
                </div>
              ))}
            </div>
          </div>

          <div className="card">
            <div className="card-header">
              <h3 className="card-title">Technician Verdict Feedback</h3>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <input
                className="input"
                placeholder="Corrected verdict (if disagreeing)..."
                value={correctedVerdict}
                onChange={(e) => setCorrectedVerdict(e.target.value)}
              />
              <textarea
                className="textarea"
                placeholder="Feedback note for AI accuracy tracking..."
                value={feedbackNote}
                onChange={(e) => setFeedbackNote(e.target.value)}
              />
              <div style={{ display: "flex", gap: 8 }}>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => submitFeedback("agree")}
                  disabled={busy}
                >
                  Agree with AI
                </button>
                <button
                  type="button"
                  className="btn btn-danger"
                  onClick={() => submitFeedback("disagree")}
                  disabled={busy}
                >
                  Disagree
                </button>
              </div>
            </div>

            <SectionRule label="Recorded Feedback" />
            <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 10 }}>
              {detail.feedback.map((fb) => (
                <div key={fb.id} className="code-block">
                  <strong>{fb.decision}</strong>
                  {fb.corrected_verdict ? ` (${fb.corrected_verdict})` : ""}: {fb.note || "No note"}
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : null}
    </Layout>
  );
}
