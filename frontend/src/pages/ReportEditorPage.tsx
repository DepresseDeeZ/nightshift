import { useEffect, useState } from "react";
import { apiRequest, IncidentReport } from "../api/client";
import { Layout } from "../components/Layout";
import { StatusDot } from "../components/SecurityWidgets";

export function ReportEditorPage() {
  const [reports, setReports] = useState<IncidentReport[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [title, setTitle] = useState("");
  const [markdown, setMarkdown] = useState("");
  const [status, setStatus] = useState("draft");
  const [exportedMd, setExportedMd] = useState("");
  const [exportedName, setExportedName] = useState("");
  const [busy, setBusy] = useState(false);
  const [banner, setBanner] = useState<{ kind: "success" | "error"; text: string } | null>(null);

  const loadReports = async () => {
    try {
      const res = await apiRequest<IncidentReport[]>("/reports");
      setReports(res);
      if (res.length > 0 && !selectedId) {
        selectReport(res[0]);
      }
    } catch (err) {
      setBanner({
        kind: "error",
        text: err instanceof Error ? err.message : "Failed to load reports",
      });
    }
  };

  useEffect(() => {
    loadReports();
  }, []);

  const selectReport = (r: IncidentReport) => {
    setSelectedId(r.id);
    setTitle(r.title);
    setMarkdown(r.content_markdown);
    setStatus(r.status);
    setExportedMd("");
    setExportedName("");
  };

  const saveReport = async () => {
    if (!selectedId) return;
    setBusy(true);
    setBanner(null);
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
      setBanner({ kind: "success", text: "Report saved." });
    } catch (err) {
      setBanner({
        kind: "error",
        text: err instanceof Error ? err.message : "Failed to save report",
      });
    } finally {
      setBusy(false);
    }
  };

  const exportReport = async () => {
    if (!selectedId) return;
    setBusy(true);
    setBanner(null);
    try {
      const res = await apiRequest<{ filename: string; content_markdown: string }>(
        `/reports/${selectedId}/export`,
        { method: "POST" }
      );
      setExportedName(res.filename);
      setExportedMd(res.content_markdown);
      setBanner({ kind: "success", text: `Exported ${res.filename}.` });
      await loadReports();
    } catch (err) {
      setBanner({
        kind: "error",
        text: err instanceof Error ? err.message : "Failed to export report",
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Layout>
      <div className="page-header">
        <div>
          <h1 className="page-title">NIS2 Incident Reports</h1>
          <p className="page-subtitle">
            Bilingual DE/EN regulatory drafts for 24h early warnings, 72h notifications, and final reports.
          </p>
        </div>
        {selectedId ? (
          <div className="page-actions">
            <button type="button" className="btn" onClick={saveReport} disabled={busy}>
              Save Draft
            </button>
            <button type="button" className="btn btn-primary" onClick={exportReport} disabled={busy}>
              Export Markdown
            </button>
          </div>
        ) : null}
      </div>

      {banner ? <div className={`banner ${banner.kind}`}>{banner.text}</div> : null}

      <div className="grid-2" style={{ gridTemplateColumns: "320px 1fr" }}>
        <div className="card" style={{ padding: 12, display: "flex", flexDirection: "column", gap: 6 }}>
          <div className="nav-group-label" style={{ padding: "4px 6px" }}>
            Drafts ({reports.length})
          </div>
          {reports.map((r) => (
            <button
              key={r.id}
              type="button"
              className={`demo-chip ${selectedId === r.id ? "active" : ""}`}
              style={
                selectedId === r.id
                  ? { background: "var(--bg-elevated)", borderColor: "var(--border-strong)" }
                  : undefined
              }
              onClick={() => selectReport(r)}
            >
              <div style={{ display: "flex", justifyContent: "space-between", width: "100%", gap: 6 }}>
                <span style={{ fontWeight: 600, fontSize: 12.5 }}>{r.title}</span>
                <span className="badge mono">{r.language.toUpperCase()}</span>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between", width: "100%", marginTop: 4 }}>
                <span className="subtle mono" style={{ fontSize: 11 }}>
                  {r.report_type}
                </span>
                <StatusDot
                  tone={r.status === "exported" ? "emerald" : "amber"}
                  label={r.status}
                />
              </div>
            </button>
          ))}
          {reports.length === 0 ? (
            <p className="muted" style={{ fontSize: 12.5, padding: 8, margin: 0 }}>
              No NIS2 drafts yet. Draft one from any Case Detail page.
            </p>
          ) : null}
        </div>

        <div className="card" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          {selectedId ? (
            <>
              <div className="grid-2">
                <div className="field">
                  <label className="field-label" htmlFor="report-title">
                    Report Title
                  </label>
                  <input
                    id="report-title"
                    className="input"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                  />
                </div>
                <div className="field">
                  <label className="field-label" htmlFor="report-status">
                    Status
                  </label>
                  <select
                    id="report-status"
                    className="select"
                    value={status}
                    onChange={(e) => setStatus(e.target.value)}
                  >
                    <option value="draft">draft</option>
                    <option value="ready">ready</option>
                    <option value="exported">exported</option>
                  </select>
                </div>
              </div>

              <div className="field">
                <label className="field-label" htmlFor="report-markdown">
                  Markdown Content
                </label>
                <textarea
                  id="report-markdown"
                  className="textarea mono"
                  style={{ minHeight: 340 }}
                  value={markdown}
                  onChange={(e) => setMarkdown(e.target.value)}
                />
              </div>

              {exportedMd ? (
                <div>
                  <div className="field-label" style={{ marginBottom: 6 }}>
                    Exported Artifact: <span className="mono">{exportedName}</span>
                  </div>
                  <div className="code-block">{exportedMd}</div>
                </div>
              ) : null}
            </>
          ) : (
            <p className="muted" style={{ margin: 0 }}>
              Select a report draft on the left to edit or export.
            </p>
          )}
        </div>
      </div>
    </Layout>
  );
}
