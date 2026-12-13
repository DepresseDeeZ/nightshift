import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { apiRequest, ClientItem, MonthlySummary, PortalIncident } from "../api/client";
import { AccuracyRing, SectionRule, StatWidget } from "../components/SecurityWidgets";
import { useAuth } from "../context/AuthContext";

export function ClientPortalPage() {
  const { user, isMsp } = useAuth();
  const canSignOff = user?.role === "client_md" || user?.role === "msp_admin";

  const [clients, setClients] = useState<ClientItem[]>([]);
  const [selectedClientId, setSelectedClientId] = useState("");
  const [incidents, setIncidents] = useState<PortalIncident[]>([]);
  const [summary, setSummary] = useState<MonthlySummary | null>(null);
  const [signoffNote, setSignoffNote] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (isMsp) {
      void apiRequest<ClientItem[]>("/clients")
        .then((cls) => {
          setClients(cls);
          if (cls.length > 0 && !selectedClientId) setSelectedClientId(cls[0].id);
        })
        .catch(() => {});
    }
  }, [isMsp]);

  const loadPortal = async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = isMsp && selectedClientId ? `?client_id=${selectedClientId}` : "";
      const [incRes, sumRes] = await Promise.all([
        apiRequest<PortalIncident[]>(`/portal/incidents${qs}`),
        apiRequest<MonthlySummary>(`/portal/monthly-summary${qs}`),
      ]);
      setIncidents(incRes);
      setSummary(sumRes);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load client portal");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!isMsp || selectedClientId) {
      void loadPortal();
    }
  }, [isMsp, selectedClientId]);

  const submitSignoff = async () => {
    setError(null);
    setNotice(null);
    try {
      await apiRequest("/portal/monthly-summary/sign-off", {
        method: "POST",
        body: JSON.stringify({
          client_id: isMsp ? selectedClientId : undefined,
          period_month: summary?.period_month,
          note: signoffNote,
        }),
      });
      setNotice("Monthly security summary signed off.");
      await loadPortal();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sign-off failed");
    }
  };

  const resolutionRate =
    summary && summary.total_incidents > 0
      ? (summary.contained_or_resolved / summary.total_incidents) * 100
      : 100;

  return (
    <div className="form-stack">
      <div className="page-header">
        <div>
          <h1>Client Security Portal</h1>
          <p className="page-subtitle">
            Plain-language incident status and monthly executive oversight for your company.
          </p>
        </div>
        {isMsp && clients.length > 0 && (
          <select
            aria-label="Preview client portal"
            className="select"
            style={{ width: "280px" }}
            value={selectedClientId}
            onChange={(e) => setSelectedClientId(e.target.value)}
          >
            {clients.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        )}
      </div>

      {notice && <div className="banner">{notice}</div>}
      {error && <div className="banner banner-error">{error}</div>}

      {loading && !summary ? (
        <div className="card">Loading client portal...</div>
      ) : (
        <>
          {summary && (
            <>
              <div className="hero-metrics-row">
                <AccuracyRing
                  percent={resolutionRate}
                  label="Handled"
                  sublabel={`${summary.contained_or_resolved} of ${summary.total_incidents} contained or resolved`}
                />

                <section className="card form-stack">
                  <div className="inline-controls" style={{ justifyContent: "space-between" }}>
                    <h2 style={{ margin: 0 }}>
                      Monthly Summary: {summary.client_name} ({summary.period_month})
                    </h2>
                    {summary.signoff ? (
                      <span className="badge badge-ok">
                        Signed off by {summary.signoff.signed_off_email}
                      </span>
                    ) : (
                      <span className="badge badge-pending">Pending MD Sign-off</span>
                    )}
                  </div>

                  <div className="kpi-grid">
                    <StatWidget label="Total Incidents" value={summary.total_incidents} />
                    <StatWidget
                      label="Critical / High"
                      value={summary.critical_or_high}
                      tone={summary.critical_or_high > 0 ? "high" : "ok"}
                    />
                    <StatWidget
                      label="Contained / Resolved"
                      value={summary.contained_or_resolved}
                      tone="ok"
                    />
                    <StatWidget
                      label="Reportable Flagged"
                      value={summary.reportable_incidents}
                      tone={summary.reportable_incidents > 0 ? "medium" : "default"}
                    />
                    <StatWidget
                      label="Actions (Simulated)"
                      value={summary.actions_executed_simulated}
                    />
                  </div>

                  {canSignOff && (
                    <>
                      <SectionRule label="Managing Director Sign-Off" />
                      <div className="inline-controls">
                        <input
                          className="input"
                          style={{ maxWidth: "360px" }}
                          value={signoffNote}
                          onChange={(e) => setSignoffNote(e.target.value)}
                          placeholder="Executive oversight note (optional)"
                        />
                        <button type="button" className="btn btn-primary" onClick={submitSignoff}>
                          {summary.signoff ? "Update MD Sign-Off" : "Sign Off Monthly Summary"}
                        </button>
                      </div>
                    </>
                  )}
                </section>
              </div>
            </>
          )}

          <SectionRule label={`Company Incidents (${incidents.length})`} />

          <section className="card form-stack">
            <h2>Plain-Language Incidents</h2>
            <p className="section-intro">
              Only incidents belonging to your organization are visible here. Internal SOC scratch
              notes stay hidden.
            </p>
            {incidents.length === 0 ? (
              <p>No security incidents recorded for this organization.</p>
            ) : (
              incidents.map((inc) => (
                <div key={inc.case_id} className="banner form-stack">
                  <div className="inline-controls" style={{ justifyContent: "space-between" }}>
                    <div className="inline-controls">
                      <span className="mono">{inc.case_number}</span>
                      <span className={`badge badge-${inc.severity}`}>{inc.severity}</span>
                      <span className="badge badge-medium">{inc.status}</span>
                    </div>
                    <Link to={`/cases/${inc.case_id}`} className="btn">
                      Inspect Details
                    </Link>
                  </div>
                  <strong>{inc.title}</strong>
                  <div>{inc.plain_summary}</div>
                  <div className="mono" style={{ fontSize: "0.78rem", color: "var(--text-muted)" }}>
                    Simulated actions executed: {inc.actions_executed} | Pending approval:{" "}
                    {inc.actions_pending} | Reportable: {inc.is_potentially_reportable ? "Yes" : "No"}
                  </div>
                </div>
              ))
            )}
          </section>
        </>
      )}
    </div>
  );
}
