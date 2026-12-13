import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { apiRequest, CaseSummary, IncidentReport } from "../api/client";
import { SectionRule } from "../components/SecurityWidgets";
import { useAuth } from "../context/AuthContext";

export function ReportEditorPage() {
  const { isMsp } = useAuth();
  const [searchParams] = useSearchParams();
  const initialCaseId = searchParams.get("case_id") || "";

  const [reports, setReports] = useState<IncidentReport[]>([]);
  const [cases, setCases] = useState<CaseSummary[]>([]);
  const [selectedReport, setSelectedReport] = useState<IncidentReport | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editMarkdown, setEditMarkdown] = useState("");
  const [editStatus, setEditStatus] = useState<"draft" | "in_review">("draft");

  const [newCaseId, setNewCaseId] = useState(initialCaseId);
  const [newType, setNewType] = useState("nis2_early_warning");
  const [newLang, setNewLang] = useState<"de" | "en">("de");

  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const selectReport = (r: IncidentReport) => {
    setSelectedReport(r);
    setEditTitle(r.title);
    setEditMarkdown(r.content_markdown);
    setEditStatus(r.status === "in_review" ? "in_review" : "draft");
  };

  const loadData = async () => {
    setLoading(true);
    setError(null);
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
      if (repRes.length > 0 && !selectedReport) {
        selectReport(repRes[0]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load reports");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, []);

  const createDraft = async () => {
    if (!newCaseId) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const created = await apiRequest<IncidentReport>(`/cases/${newCaseId}/reports/draft`, {
        method: "POST",
        body: JSON.stringify({ report_type: newType, language: newLang }),
      });
      setReports((prev) => [created, ...prev]);
      selectReport(created);
      setNotice("Draft created. Review carefully before exporting.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create draft");
    } finally {
      setBusy(false);
    }
  };

  const saveDraft = async () => {
    if (!selectedReport) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const updated = await apiRequest<IncidentReport>(`/reports/${selectedReport.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          title: editTitle,
          content_markdown: editMarkdown,
          status: editStatus,
        }),
      });
      setReports((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
      selectReport(updated);
      setNotice("Draft saved.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save draft");
    } finally {
      setBusy(false);
    }
  };

  const exportDraft = async () => {
    if (!selectedReport) return;
    setBusy(true);
    setError(null);
    try {
      const exp = await apiRequest<{ filename: string; content_markdown: string }>(
        `/reports/${selectedReport.id}/export`,
        { method: "POST" },
      );
      const blob = new Blob([exp.content_markdown], { type: "text/markdown;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = exp.filename;
      link.click();
      URL.revokeObjectURL(url);
      setNotice(`Exported ${exp.filename}. Remember: NightShift never auto-submits.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Export failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="form-stack">
      <div className="page-header">
        <div>
          <h1>NIS2 & GDPR Report Editor</h1>
          <p className="page-subtitle">
            Generate German (DE) or English (EN) drafts for BSIG § 32 and GDPR Art. 33 review.
          </p>
        </div>
      </div>

      <div className="banner banner-warn">
        <strong>DRAFT ONLY:</strong> NightShift never submits reports to the BSI or any data
        protection authority. A responsible human must review, edit, and submit manually.
      </div>

      {isMsp && (
        <section className="card inline-controls">
          <select
            aria-label="Select case for draft"
            className="select"
            style={{ maxWidth: "320px" }}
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
            className="select"
            style={{ width: "220px" }}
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
            className="select"
            style={{ width: "140px" }}
            value={newLang}
            onChange={(e) => setNewLang(e.target.value as "de" | "en")}
          >
            <option value="de">Deutsch (DE)</option>
            <option value="en">English (EN)</option>
          </select>
          <button type="button" className="btn btn-primary" onClick={createDraft} disabled={busy}>
            Generate Draft
          </button>
        </section>
      )}

      {notice && <div className="banner">{notice}</div>}
      {error && <div className="banner banner-error">{error}</div>}

      <SectionRule label={`Draft Workspace (${reports.length})`} />

      <div className="split-grid">
        <section className="card form-stack">
          <h2>Saved Drafts</h2>
          {loading ? (
            <p>Loading drafts...</p>
          ) : reports.length === 0 ? (
            <p>No report drafts yet. Pick a case above and click Generate Draft.</p>
          ) : (
            reports.map((r) => (
              <button
                key={r.id}
                type="button"
                className="btn"
                style={{
                  justifyContent: "space-between",
                  width: "100%",
                  borderColor:
                    selectedReport?.id === r.id ? "var(--accent)" : "var(--border-subtle)",
                }}
                onClick={() => selectReport(r)}
              >
                <span style={{ textAlign: "left" }}>
                  {r.report_type} ({r.language.toUpperCase()})
                </span>
                <span className="badge badge-pending">{r.status}</span>
              </button>
            ))
          )}
        </section>

        <section className="card form-stack">
          <h2>Draft Content</h2>
          {!selectedReport ? (
            <p>Select or generate a draft to review and export.</p>
          ) : (
            <>
              <div>
                <label htmlFor="report-title" className="field-label">
                  Title
                </label>
                <input
                  id="report-title"
                  className="input"
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  disabled={!isMsp}
                />
              </div>
              <div>
                <label htmlFor="report-md" className="field-label">
                  Markdown Content
                </label>
                <textarea
                  id="report-md"
                  className="textarea mono"
                  style={{ minHeight: "280px" }}
                  value={editMarkdown}
                  onChange={(e) => setEditMarkdown(e.target.value)}
                  disabled={!isMsp}
                />
              </div>
              <div className="inline-controls">
                {isMsp && (
                  <>
                    <select
                      aria-label="Draft status"
                      className="select"
                      style={{ width: "160px" }}
                      value={editStatus}
                      onChange={(e) => setEditStatus(e.target.value as "draft" | "in_review")}
                    >
                      <option value="draft">draft</option>
                      <option value="in_review">in_review</option>
                    </select>
                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={saveDraft}
                      disabled={busy}
                    >
                      Save Draft
                    </button>
                  </>
                )}
                <button type="button" className="btn" onClick={exportDraft} disabled={busy}>
                  Export Draft (.md)
                </button>
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
