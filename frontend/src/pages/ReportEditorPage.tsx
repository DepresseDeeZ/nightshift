import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { apiRequest, CaseSummary, IncidentReport } from "@/api/client";
import { useAuth } from "@/context/AuthContext";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  EmptyState,
  ErrorBanner,
  StatusIndicator,
  SuccessBanner,
} from "@/components/SecurityWidgets";

export function ReportEditorPage() {
  const { isMsp } = useAuth();
  const [searchParams] = useSearchParams();
  const initialCaseId = searchParams.get("case_id") || "";

  const [reports, setReports] = useState<IncidentReport[]>([]);
  const [cases, setCases] = useState<CaseSummary[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [title, setTitle] = useState("");
  const [markdown, setMarkdown] = useState("");
  const [status, setStatus] = useState<"draft" | "in_review">("draft");

  const [newCaseId, setNewCaseId] = useState(initialCaseId);
  const [newType, setNewType] = useState("nis2_early_warning");
  const [newLang, setNewLang] = useState<"de" | "en">("de");

  const [exportedMd, setExportedMd] = useState("");
  const [exportedName, setExportedName] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const selectReport = (r: IncidentReport) => {
    setSelectedId(r.id);
    setTitle(r.title);
    setMarkdown(r.content_markdown);
    setStatus(r.status === "in_review" ? "in_review" : "draft");
    setExportedMd("");
    setExportedName("");
  };

  const loadReports = async () => {
    setLoading(true);
    setError("");
    try {
      const [repRes, caseRes] = await Promise.all([
        apiRequest<IncidentReport[]>("/reports"),
        apiRequest<CaseSummary[]>("/cases"),
      ]);
      setReports(repRes);
      setCases(caseRes);
      if (!newCaseId && caseRes.length > 0) {
        setNewCaseId(caseRes[0].id);
      }
      if (repRes.length > 0 && !selectedId) {
        selectReport(repRes[0]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load reports");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadReports();
  }, []);

  const createDraft = async () => {
    if (!newCaseId) return;
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      const created = await apiRequest<IncidentReport>(`/cases/${newCaseId}/reports/draft`, {
        method: "POST",
        body: JSON.stringify({ report_type: newType, language: newLang }),
      });
      setReports((prev) => [created, ...prev]);
      selectReport(created);
      setSuccess("Draft created. Review carefully before exporting.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create draft");
    } finally {
      setBusy(false);
    }
  };

  const saveReport = async () => {
    if (!selectedId) return;
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      const updated = await apiRequest<IncidentReport>(`/reports/${selectedId}`, {
        method: "PATCH",
        body: JSON.stringify({
          title,
          content_markdown: markdown,
          status,
        }),
      });
      setReports((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
      selectReport(updated);
      setSuccess("Draft saved.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save report");
    } finally {
      setBusy(false);
    }
  };

  const exportReport = async () => {
    if (!selectedId) return;
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      const res = await apiRequest<{ filename: string; content_markdown: string }>(
        `/reports/${selectedId}/export`,
        { method: "POST" }
      );
      const blob = new Blob([res.content_markdown], { type: "text/markdown;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = res.filename;
      link.click();
      URL.revokeObjectURL(url);
      setExportedName(res.filename);
      setExportedMd(res.content_markdown);
      setSuccess(`Exported ${res.filename}. Remember: NightShift never auto-submits.`);
      await loadReports();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to export report");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            NIS2 & GDPR Report Editor
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Generate German (DE) or English (EN) drafts for BSIG § 32 and GDPR Art. 33 review.
          </p>
        </div>
        {selectedId ? (
          <div className="flex gap-2">
            {isMsp ? (
              <Button variant="outline" onClick={saveReport} disabled={busy}>
                Save Draft
              </Button>
            ) : null}
            <Button variant="default" onClick={exportReport} disabled={busy}>
              Export Draft (.md)
            </Button>
          </div>
        ) : null}
      </div>

      <div
        role="note"
        className="rounded-md border border-orange-500/35 bg-orange-500/10 px-4 py-3 text-xs text-orange-800 dark:text-[#E78A53]"
      >
        <strong>DRAFT ONLY:</strong> NightShift never submits reports to the BSI or any data
        protection authority. A responsible human must review, edit, and submit manually.
      </div>

      {isMsp ? (
        <Card>
          <CardContent className="flex flex-wrap items-center gap-2 p-4">
            <select
              aria-label="Select case for draft"
              className="h-9 min-w-[220px] flex-1 rounded-md border border-input bg-background px-3 text-xs text-foreground"
              value={newCaseId}
              onChange={(e) => setNewCaseId(e.target.value)}
            >
              {cases.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.case_number} | {c.title}
                </option>
              ))}
            </select>
            <select
              aria-label="Report type"
              className="h-9 rounded-md border border-input bg-background px-3 text-xs text-foreground"
              value={newType}
              onChange={(e) => setNewType(e.target.value)}
            >
              <option value="nis2_early_warning">NIS2 Early Warning (24h)</option>
              <option value="nis2_notification">NIS2 Notification (72h)</option>
              <option value="nis2_final">NIS2 Final Report (1 month)</option>
              <option value="gdpr_breach">GDPR Breach Note (72h)</option>
            </select>
            <select
              aria-label="Report language"
              className="h-9 rounded-md border border-input bg-background px-3 text-xs text-foreground"
              value={newLang}
              onChange={(e) => setNewLang(e.target.value as "de" | "en")}
            >
              <option value="de">Deutsch (DE)</option>
              <option value="en">English (EN)</option>
            </select>
            <Button variant="default" onClick={createDraft} disabled={busy || !newCaseId}>
              Generate Draft
            </Button>
          </CardContent>
        </Card>
      ) : null}

      {error ? <ErrorBanner message={error} onRetry={loadReports} /> : null}
      {success ? <SuccessBanner message={success} /> : null}

      {loading ? (
        <Card>
          <CardContent className="p-8 text-xs text-muted-foreground">
            Loading report drafts...
          </CardContent>
        </Card>
      ) : reports.length === 0 ? (
        <EmptyState
          title="No report drafts yet"
          description="Pick a case above and click Generate Draft to create a DE or EN NIS2/GDPR draft."
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[300px_1fr]">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle>Saved Drafts ({reports.length})</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-2">
              {reports.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => selectReport(r)}
                  className={`flex flex-col gap-1.5 rounded-md border p-3 text-left transition-colors ${
                    selectedId === r.id
                      ? "border-foreground bg-accent"
                      : "border-border bg-background hover:bg-muted/60"
                  }`}
                >
                  <div className="flex w-full items-start justify-between gap-2">
                    <span className="text-xs font-medium text-foreground">{r.title}</span>
                    <Badge variant="outline">{r.language.toUpperCase()}</Badge>
                  </div>
                  <div className="flex w-full items-center justify-between gap-2">
                    <span className="font-mono text-[11px] text-muted-foreground">
                      {r.report_type}
                    </span>
                    <StatusIndicator
                      tone={r.status === "in_review" ? "success" : "warning"}
                      label={r.status}
                    />
                  </div>
                </button>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardContent className="flex flex-col gap-4 p-5">
              {selectedId ? (
                <>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div className="flex flex-col gap-1.5">
                      <Label htmlFor="report-title">Report Title</Label>
                      <Input
                        id="report-title"
                        value={title}
                        onChange={(e) => setTitle(e.target.value)}
                        disabled={!isMsp}
                      />
                    </div>
                    <div className="flex flex-col gap-1.5">
                      <Label htmlFor="report-status">Status</Label>
                      <select
                        id="report-status"
                        className="h-9 rounded-md border border-input bg-background px-3 text-xs text-foreground"
                        value={status}
                        onChange={(e) => setStatus(e.target.value as "draft" | "in_review")}
                        disabled={!isMsp}
                      >
                        <option value="draft">draft</option>
                        <option value="in_review">in_review</option>
                      </select>
                    </div>
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor="report-markdown">Markdown Content</Label>
                    <Textarea
                      id="report-markdown"
                      className="min-h-[340px] font-mono text-xs"
                      value={markdown}
                      onChange={(e) => setMarkdown(e.target.value)}
                      disabled={!isMsp}
                    />
                  </div>

                  {exportedMd ? (
                    <div className="flex flex-col gap-1.5">
                      <div className="text-xs font-medium text-muted-foreground">
                        Exported artifact: <span className="font-mono text-foreground">{exportedName}</span>
                      </div>
                      <pre className="max-h-72 overflow-auto rounded border border-border bg-background p-3 font-mono text-xs text-muted-foreground whitespace-pre-wrap">
                        {exportedMd}
                      </pre>
                    </div>
                  ) : null}
                </>
              ) : null}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
