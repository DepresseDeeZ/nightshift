import { useEffect, useState } from "react";
import { apiRequest, IncidentReport } from "@/api/client";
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
  const [reports, setReports] = useState<IncidentReport[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [title, setTitle] = useState("");
  const [markdown, setMarkdown] = useState("");
  const [status, setStatus] = useState("draft");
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
    setStatus(r.status);
    setExportedMd("");
    setExportedName("");
  };

  const loadReports = async () => {
    setLoading(true);
    setError("");
    try {
      const res = await apiRequest<IncidentReport[]>("/reports");
      setReports(res);
      if (res.length > 0 && !selectedId) {
        selectReport(res[0]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load reports");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadReports();
  }, []);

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
      setExportedName(res.filename);
      setExportedMd(res.content_markdown);
      setSuccess(`Exported ${res.filename}.`);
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
            NIS2 Incident Reports
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Edit and export DE/EN drafts for 24h early warnings, 72h notifications, and final reports.
          </p>
        </div>
        {selectedId ? (
          <div className="flex gap-2">
            <Button variant="outline" onClick={saveReport} disabled={busy}>
              Save Draft
            </Button>
            <Button variant="default" onClick={exportReport} disabled={busy}>
              Export Markdown
            </Button>
          </div>
        ) : null}
      </div>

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
          title="No NIS2 drafts yet"
          description="Open any reportable case in the Queue and click Draft 24h NIS2 (DE) to create a draft."
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[300px_1fr]">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle>Drafts ({reports.length})</CardTitle>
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
                      tone={r.status === "exported" ? "success" : "warning"}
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
                      />
                    </div>
                    <div className="flex flex-col gap-1.5">
                      <Label htmlFor="report-status">Status</Label>
                      <select
                        id="report-status"
                        className="h-9 rounded-md border border-input bg-background px-3 text-xs text-foreground"
                        value={status}
                        onChange={(e) => setStatus(e.target.value)}
                      >
                        <option value="draft">draft</option>
                        <option value="ready">ready</option>
                        <option value="exported">exported</option>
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
