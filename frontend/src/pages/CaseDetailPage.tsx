import { FormEvent, useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { apiRequest, CaseDetail, DeadlineItem } from "@/api/client";
import { useAuth } from "@/context/AuthContext";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { InteractiveLogsTable } from "@/components/InteractiveLogsTable";
import {
  EmptyState,
  ErrorBanner,
  LiveCountdownCard,
  SeverityBadge,
  StatusIndicator,
  SuccessBanner,
} from "@/components/SecurityWidgets";

export function CaseDetailPage() {
  const { caseId } = useParams<{ caseId: string }>();
  const { isMsp } = useAuth();
  const navigate = useNavigate();

  const [detail, setDetail] = useState<CaseDetail | null>(null);
  const [deadlines, setDeadlines] = useState<DeadlineItem[]>([]);
  const [activeTab, setActiveTab] = useState("investigation");
  const [highlightedEventId, setHighlightedEventId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [commentBody, setCommentBody] = useState("");
  const [commentVisible, setCommentVisible] = useState(false);
  const [feedbackNote, setFeedbackNote] = useState("");
  const [correctedVerdict, setCorrectedVerdict] = useState("");
  const [actionNotes, setActionNotes] = useState<Record<string, string>>({});

  const loadAll = async () => {
    if (!caseId) return;
    setLoading(true);
    setError("");
    try {
      const [caseRes, dlRes] = await Promise.all([
        apiRequest<CaseDetail>(`/cases/${caseId}`),
        apiRequest<DeadlineItem[]>(`/cases/${caseId}/deadlines`).catch(() => []),
      ]);
      setDetail(caseRes);
      setDeadlines(dlRes);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load case detail");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, [caseId]);

  const jumpToEvent = (eventId: string) => {
    setHighlightedEventId(eventId);
    setActiveTab("events");
    window.setTimeout(() => {
      const el = document.getElementById(`event-${eventId}`);
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "center" });
      }
    }, 60);
  };

  const runInvestigation = async () => {
    if (!caseId) return;
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      await apiRequest(`/cases/${caseId}/investigate`, { method: "POST" });
      setSuccess("AI investigation completed.");
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Investigation failed");
    } finally {
      setBusy(false);
    }
  };

  const patchCase = async (patch: Record<string, unknown>) => {
    if (!caseId) return;
    setBusy(true);
    setError("");
    try {
      await apiRequest(`/cases/${caseId}`, {
        method: "PATCH",
        body: JSON.stringify(patch),
      });
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update case");
    } finally {
      setBusy(false);
    }
  };

  const draftNis2 = async (reportType: string, language: "de" | "en") => {
    if (!caseId) return;
    setBusy(true);
    setError("");
    try {
      await apiRequest(`/cases/${caseId}/reports/draft`, {
        method: "POST",
        body: JSON.stringify({ report_type: reportType, language }),
      });
      navigate(`/reports?case_id=${caseId}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to draft NIS2 report");
    } finally {
      setBusy(false);
    }
  };

  const decideAction = async (actionId: string, decision: "approve" | "reject") => {
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      await apiRequest(`/actions/${actionId}/${decision}`, {
        method: "POST",
        body: JSON.stringify({ note: actionNotes[actionId] || `${decision}d via Case Detail` }),
      });
      setSuccess(`Action ${decision}d.`);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : `Action ${decision} failed`);
    } finally {
      setBusy(false);
    }
  };

  const submitComment = async (e: FormEvent) => {
    e.preventDefault();
    if (!caseId || !commentBody.trim()) return;
    setBusy(true);
    setError("");
    try {
      await apiRequest(`/cases/${caseId}/comments`, {
        method: "POST",
        body: JSON.stringify({
          body: commentBody.trim(),
          is_client_visible: isMsp ? commentVisible : true,
        }),
      });
      setCommentBody("");
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to post comment");
    } finally {
      setBusy(false);
    }
  };

  const submitFeedback = async (decision: "agree" | "disagree") => {
    if (!caseId) return;
    setBusy(true);
    setError("");
    setSuccess("");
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
      setSuccess("Technician feedback recorded.");
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to submit feedback");
    } finally {
      setBusy(false);
    }
  };

  const c = detail?.case;
  const latestInv = detail?.investigations[0];

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <Button size="sm" variant="outline" onClick={() => navigate("/queue")}>
              Back to Queue
            </Button>
            {c ? <SeverityBadge severity={c.severity} /> : null}
            {c ? <Badge variant="outline">{c.case_number}</Badge> : null}
            {c?.is_potentially_reportable ? <Badge variant="high">NIS2 Reportable</Badge> : null}
            {c?.gdpr_possible_breach ? <Badge variant="critical">GDPR Flagged</Badge> : null}
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            {c ? c.title : loading ? "Loading case..." : "Case"}
          </h1>
          <p className="mt-1 text-xs text-muted-foreground font-mono">
            {c
              ? `Actor: ${c.primary_actor || "n/a"} · Device: ${c.primary_device || "n/a"} · Priority ${c.priority_score}`
              : ""}
          </p>
        </div>

        {c && isMsp ? (
          <div className="flex flex-wrap items-center gap-2">
            <select
              className="h-9 rounded-md border border-input bg-background px-3 text-xs text-foreground"
              value={c.status}
              onChange={(e) => void patchCase({ status: e.target.value })}
              disabled={busy}
              aria-label="Case status"
            >
              <option value="open">Open</option>
              <option value="investigating">Investigating</option>
              <option value="needs_human">Needs Human</option>
              <option value="contained">Contained</option>
              <option value="resolved">Resolved</option>
              <option value="false_positive">False Positive</option>
            </select>
            <Button
              variant={c.is_potentially_reportable ? "secondary" : "outline"}
              onClick={() =>
                void patchCase({ is_potentially_reportable: !c.is_potentially_reportable })
              }
              disabled={busy}
            >
              {c.is_potentially_reportable ? "Reportable (NIS2)" : "Mark Reportable"}
            </Button>
            <Button
              variant={c.gdpr_possible_breach ? "destructive" : "outline"}
              onClick={() => void patchCase({ gdpr_possible_breach: !c.gdpr_possible_breach })}
              disabled={busy}
            >
              {c.gdpr_possible_breach ? "GDPR Flagged" : "Flag GDPR Breach"}
            </Button>
            <Button
              variant="outline"
              onClick={() => void draftNis2("nis2_early_warning", "de")}
              disabled={busy}
            >
              Draft 24h NIS2 (DE)
            </Button>
            <Button variant="default" onClick={() => void runInvestigation()} disabled={busy}>
              {busy ? "Working..." : "Run Investigation"}
            </Button>
          </div>
        ) : null}
      </div>

      {error ? <ErrorBanner message={error} onRetry={loadAll} /> : null}
      {success ? <SuccessBanner message={success} /> : null}

      {c?.is_potentially_reportable && deadlines.length > 0 ? (
        <Card>
          <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle>Statutory Reporting Countdowns (Drafts Only)</CardTitle>
              <CardDescription>
                Deadlines tick live from time of awareness. Humans always review and submit.
              </CardDescription>
            </div>
            <Button
              size="sm"
              variant="default"
              onClick={() => navigate(`/reports?case_id=${c.id}`)}
            >
              Open Report Editor
            </Button>
          </CardHeader>
          <CardContent className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {deadlines.map((dl) => (
              <LiveCountdownCard
                key={dl.report_type}
                dueAt={dl.due_at}
                label={`${dl.label_en} (${dl.report_type})`}
              />
            ))}
          </CardContent>
        </Card>
      ) : null}

      {detail ? (
        <Tabs value={activeTab} onValueChange={setActiveTab}>
          <TabsList>
            <TabsTrigger value="investigation">Investigation</TabsTrigger>
            <TabsTrigger value="events">Events ({detail.events.length})</TabsTrigger>
            <TabsTrigger value="actions">Actions ({detail.actions.length})</TabsTrigger>
            <TabsTrigger value="notes">
              Notes & Feedback ({detail.comments.length + detail.feedback.length})
            </TabsTrigger>
          </TabsList>

          <TabsContent value="investigation" className="flex flex-col gap-4">
            {latestInv ? (
              <>
                <Card>
                  <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-2">
                    <div>
                      <CardTitle>
                        Verdict: {latestInv.verdict || "pending"}{" "}
                        {latestInv.confidence !== null
                          ? `(${Math.round(latestInv.confidence * 100)}% confidence)`
                          : ""}
                      </CardTitle>
                      <CardDescription className="font-mono">
                        {latestInv.provider} / {latestInv.model} · {latestInv.duration_ms}ms · $
                        {latestInv.cost_usd.toFixed(4)}
                      </CardDescription>
                    </div>
                    <div className="flex gap-2">
                      {latestInv.prompt_injection_detected ? (
                        <Badge variant="critical">Prompt Injection Blocked</Badge>
                      ) : null}
                      <Badge
                        variant={latestInv.validation_status === "valid" ? "success" : "high"}
                      >
                        {latestInv.validation_status}
                      </Badge>
                    </div>
                  </CardHeader>
                  <CardContent>
                    <p className="text-sm text-foreground leading-relaxed">{latestInv.summary}</p>
                  </CardContent>
                </Card>

                <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                  <Card>
                    <CardHeader>
                      <CardTitle>Grounded Claims</CardTitle>
                    </CardHeader>
                    <CardContent className="flex flex-col gap-3">
                      {latestInv.claims.map((cl, i) => (
                        <div key={i} className="border-b border-border pb-3 last:border-b-0 last:pb-0">
                          <div className="text-sm text-foreground">{cl.statement}</div>
                          <div className="mt-2 flex flex-wrap items-center gap-1.5">
                            <span className="font-mono text-[11px] text-muted-foreground">
                              Evidence:
                            </span>
                            {cl.evidence_event_ids.length === 0 ? (
                              <span className="font-mono text-[11px] text-muted-foreground">
                                none
                              </span>
                            ) : (
                              cl.evidence_event_ids.map((eid) => (
                                <Button
                                  key={eid}
                                  size="sm"
                                  variant="outline"
                                  className="h-6 px-2 font-mono text-[11px]"
                                  onClick={() => jumpToEvent(eid)}
                                >
                                  {eid.slice(0, 8)}
                                </Button>
                              ))
                            )}
                          </div>
                        </div>
                      ))}
                    </CardContent>
                  </Card>

                  <Card>
                    <CardHeader>
                      <CardTitle>Timeline</CardTitle>
                    </CardHeader>
                    <CardContent className="flex flex-col gap-3">
                      {latestInv.timeline.map((t, i) => (
                        <div key={i} className="border-b border-border pb-3 last:border-b-0 last:pb-0">
                          <div className="font-mono text-[11px] text-muted-foreground">
                            {t.timestamp} ·{" "}
                            <button
                              type="button"
                              className="underline hover:text-foreground"
                              onClick={() => jumpToEvent(t.event_id)}
                            >
                              {t.event_id.slice(0, 8)}
                            </button>
                          </div>
                          <div className="text-sm text-foreground">{t.summary}</div>
                        </div>
                      ))}
                    </CardContent>
                  </Card>
                </div>

                <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                  <Card>
                    <CardHeader>
                      <CardTitle>Reasoning Steps</CardTitle>
                    </CardHeader>
                    <CardContent className="flex flex-col gap-2">
                      {latestInv.reasoning_steps.map((r, i) => (
                        <div
                          key={i}
                          className="rounded border border-border bg-background p-3 text-xs text-muted-foreground"
                        >
                          <span className="font-semibold text-foreground">{r.step}: </span>
                          {r.detail}
                        </div>
                      ))}
                    </CardContent>
                  </Card>

                  <Card>
                    <CardHeader>
                      <CardTitle>Tool Trace</CardTitle>
                    </CardHeader>
                    <CardContent className="flex flex-col gap-2">
                      {latestInv.tool_trace.map((tr, i) => (
                        <div
                          key={i}
                          className="rounded border border-border bg-background p-3 font-mono text-xs text-muted-foreground break-all"
                        >
                          {tr.tool}({JSON.stringify(tr.args)}) returned {tr.returned_count} rows
                        </div>
                      ))}
                    </CardContent>
                  </Card>
                </div>
              </>
            ) : (
              <EmptyState
                title="No investigation run yet"
                description="Run the bounded investigation agent to correlate events, verify claims, and propose containment."
                actionLabel={isMsp ? "Run Investigation" : undefined}
                onAction={isMsp ? () => void runInvestigation() : undefined}
              />
            )}
          </TabsContent>

          <TabsContent value="events">
            <InteractiveLogsTable
              emptyText="No OCSF events attached to this case."
              expandedId={highlightedEventId}
              highlightedId={highlightedEventId}
              onToggleId={setHighlightedEventId}
              rows={detail.events.map((ev) => ({
                id: ev.id,
                timestamp: ev.event_time,
                level:
                  ev.severity_id >= 4
                    ? "critical"
                    : ev.severity_id === 3
                    ? "high"
                    : ev.severity_id === 2
                    ? "medium"
                    : "low",
                source: ev.source_provider,
                summary: ev.message,
                status: ev.event_type,
                meta: [
                  { label: "Actor", value: ev.actor_email || "n/a" },
                  { label: "Source IP", value: ev.src_ip || "n/a" },
                  { label: "Device", value: ev.device_id || "n/a" },
                ],
                payload: ev.resource,
              }))}
            />
          </TabsContent>

          <TabsContent value="actions" className="flex flex-col gap-3">
            {detail.actions.length === 0 ? (
              <EmptyState
                title="No containment actions requested"
                description="Actions appear here when the investigation proposes containment or policy requires approval."
              />
            ) : (
              detail.actions.map((act) => (
                <Card key={act.id}>
                  <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-2">
                    <div>
                      <CardTitle>
                        {act.action_type} on <span className="font-mono">{act.target}</span>
                      </CardTitle>
                      <CardDescription>
                        Policy: {act.policy_mode_snapshot} · Requested by {act.requested_by}
                      </CardDescription>
                    </div>
                    <StatusIndicator
                      tone={
                        act.status === "executed" || act.status === "approved"
                          ? "success"
                          : act.status === "rejected"
                          ? "critical"
                          : "warning"
                      }
                      label={act.status}
                    />
                  </CardHeader>
                  <CardContent className="flex flex-col gap-3">
                    <p className="text-sm text-foreground">{act.reason}</p>
                    {isMsp && (act.status === "pending_approval" || act.status === "pending") ? (
                      <div className="flex flex-wrap items-center gap-2">
                        <Input
                          className="flex-1 min-w-[200px]"
                          placeholder="Decision note..."
                          value={actionNotes[act.id] || ""}
                          onChange={(e) =>
                            setActionNotes((prev) => ({ ...prev, [act.id]: e.target.value }))
                          }
                        />
                        <Button
                          variant="destructive"
                          size="sm"
                          onClick={() => void decideAction(act.id, "reject")}
                          disabled={busy}
                        >
                          Reject
                        </Button>
                        <Button
                          variant="default"
                          size="sm"
                          onClick={() => void decideAction(act.id, "approve")}
                          disabled={busy}
                        >
                          Approve
                        </Button>
                      </div>
                    ) : null}
                  </CardContent>
                </Card>
              ))
            )}
          </TabsContent>

          <TabsContent value="notes">
            <div className={`grid grid-cols-1 gap-4 ${isMsp ? "lg:grid-cols-2" : ""}`}>
              <Card>
                <CardHeader>
                  <CardTitle>Case Comments</CardTitle>
                </CardHeader>
                <CardContent className="flex flex-col gap-4">
                  <form onSubmit={submitComment} className="flex flex-col gap-3">
                    <Textarea
                      placeholder="Add triage note or client update..."
                      value={commentBody}
                      onChange={(e) => setCommentBody(e.target.value)}
                      required
                    />
                    {isMsp ? (
                      <label className="flex items-center gap-2 text-xs text-muted-foreground">
                        <input
                          type="checkbox"
                          checked={commentVisible}
                          onChange={(e) => setCommentVisible(e.target.checked)}
                        />
                        Visible in Client Portal
                      </label>
                    ) : null}
                    <Button type="submit" variant="default" disabled={busy}>
                      Post Comment
                    </Button>
                  </form>

                  <div className="flex flex-col gap-2 border-t border-border pt-3">
                    {detail.comments.map((cm) => (
                      <div key={cm.id} className="rounded border border-border bg-background p-3 text-xs">
                        <div className="mb-1 text-muted-foreground">
                          {cm.author_email} · {cm.is_client_visible ? "Client-visible" : "Internal"} ·{" "}
                          {new Date(cm.created_at).toLocaleString()}
                        </div>
                        <div className="text-foreground">{cm.body}</div>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>

              {isMsp ? (
                <Card>
                  <CardHeader>
                    <CardTitle>Technician Verdict Feedback</CardTitle>
                  </CardHeader>
                  <CardContent className="flex flex-col gap-4">
                    <div className="flex flex-col gap-3">
                      <Input
                        placeholder="Corrected verdict (if disagreeing)..."
                        value={correctedVerdict}
                        onChange={(e) => setCorrectedVerdict(e.target.value)}
                      />
                      <Textarea
                        placeholder="Feedback note for accuracy tracking..."
                        value={feedbackNote}
                        onChange={(e) => setFeedbackNote(e.target.value)}
                      />
                      <div className="flex gap-2">
                        <Button
                          variant="default"
                          onClick={() => void submitFeedback("agree")}
                          disabled={busy}
                        >
                          Agree with AI
                        </Button>
                        <Button
                          variant="destructive"
                          onClick={() => void submitFeedback("disagree")}
                          disabled={busy}
                        >
                          Disagree
                        </Button>
                      </div>
                    </div>

                    <div className="flex flex-col gap-2 border-t border-border pt-3">
                      {detail.feedback.map((fb) => (
                        <div key={fb.id} className="rounded border border-border bg-background p-3 text-xs">
                          <span className="font-semibold text-foreground">{fb.decision}</span>
                          {fb.corrected_verdict ? ` (${fb.corrected_verdict})` : ""}:{" "}
                          {fb.note || "No note"}
                        </div>
                      ))}
                    </div>
                  </CardContent>
                </Card>
              ) : null}
            </div>
          </TabsContent>
        </Tabs>
      ) : null}
    </div>
  );
}
