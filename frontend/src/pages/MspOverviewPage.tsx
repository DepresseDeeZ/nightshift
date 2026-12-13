import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { apiRequest, CaseSummary, MspOverview } from "../api/client";
import { SectionRule, SeverityBar, StatWidget } from "../components/SecurityWidgets";

export function MspOverviewPage() {
  const [data, setData] = useState<MspOverview | null>(null);
  const [cases, setCases] = useState<CaseSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [simRunning, setSimRunning] = useState(false);
  const [simMessage, setSimMessage] = useState<string | null>(null);

  const loadOverview = async () => {
    setLoading(true);
    setError(null);
    try {
      const [res, caseList] = await Promise.all([
        apiRequest<MspOverview>("/metrics/overview"),
        apiRequest<CaseSummary[]>("/cases"),
      ]);
      setData(res);
      setCases(caseList);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load overview");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadOverview();
  }, []);

  const handleRunSimulator = async () => {
    setSimRunning(true);
    setSimMessage(null);
    setError(null);
    try {
      const runs = await apiRequest<Array<{ run_id: string; case_id: string | null }>>(
        "/simulator/run",
        { method: "POST", body: JSON.stringify({}) },
      );
      const uniqueCases = Array.from(
        new Set(runs.map((r) => r.case_id).filter((id): id is string => Boolean(id))),
      );
      for (const caseId of uniqueCases) {
        await apiRequest(`/cases/${caseId}/investigate`, { method: "POST" });
      }
      setSimMessage(`Simulated ${runs.length} scenarios and investigated ${uniqueCases.length} cases.`);
      await loadOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Simulator run failed");
    } finally {
      setSimRunning(false);
    }
  };

  const sevCounts = {
    critical: cases.filter((c) => c.severity === "critical").length,
    high: cases.filter((c) => c.severity === "high").length,
    medium: cases.filter((c) => c.severity === "medium").length,
    low: cases.filter((c) => c.severity === "low").length,
  };

  return (
    <div className="form-stack">
      <div className="page-header">
        <div>
          <h1>MSP Operations Overview</h1>
          <p className="page-subtitle">
            Live posture across all client organizations: active investigations, human approvals, and
            NIS2 reporting duties.
          </p>
        </div>
        <div className="inline-controls">
          <button
            type="button"
            className="btn btn-primary"
            onClick={handleRunSimulator}
            disabled={simRunning}
          >
            {simRunning ? "Running Simulator..." : "Run Simulator (8 Scenarios)"}
          </button>
          <Link to="/queue" className="btn">
            Open Incident Queue
          </Link>
        </div>
      </div>

      {simMessage && <div className="banner">{simMessage}</div>}
      {error && <div className="banner banner-error">{error}</div>}

      {loading && !data ? (
        <div className="card">Loading MSP overview...</div>
      ) : !data ? (
        <div className="card">No overview data available.</div>
      ) : (
        <>
          <div className="kpi-grid">
            <StatWidget
              label="Protected Clients"
              value={data.total_clients}
              help="Isolated tenants under RLS"
            />
            <StatWidget
              label="Open / Active Cases"
              value={data.open_cases}
              help="Waiting for triage or containment"
              tone={data.open_cases > 0 ? "medium" : "ok"}
            />
            <StatWidget
              label="Critical Cases"
              value={data.critical_cases}
              help="Highest business impact"
              tone={data.critical_cases > 0 ? "critical" : "ok"}
            />
            <StatWidget
              label="Pending Approvals"
              value={data.pending_approvals}
              help="Simulated actions awaiting human OK"
              tone={data.pending_approvals > 0 ? "high" : "ok"}
            />
            <StatWidget
              label="Needs Human Review"
              value={data.needs_human_cases}
              help="Uncertain or failed AI output"
              tone={data.needs_human_cases > 0 ? "high" : "ok"}
            />
            <StatWidget
              label="Reportable (NIS2)"
              value={data.reportable_cases}
              help="Statutory deadline clocks active"
            />
          </div>

          <SectionRule label="Severity Distribution" />

          <section className="card">
            <h2>Case Severity Mix</h2>
            <p className="section-intro">
              Proportional breakdown of all correlated cases across your protected clients.
            </p>
            <SeverityBar {...sevCounts} />
          </section>

          <SectionRule label="Protected Companies" />

          <section className="card">
            <h2>Client Organizations</h2>
            <p className="section-intro">
              Click Queue or Portal on any client row to inspect their incidents directly.
            </p>
            {data.clients.length === 0 ? (
              <p>No client organizations found.</p>
            ) : (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Client</th>
                      <th>Country</th>
                      <th>NIS2 Scope</th>
                      <th>Open Cases</th>
                      <th>Critical</th>
                      <th>Pending Approvals</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.clients.map((cl) => (
                      <tr key={cl.client_id}>
                        <td>
                          <strong>{cl.name}</strong>
                          <div className="mono" style={{ fontSize: "0.78rem", color: "var(--text-muted)" }}>
                            {cl.slug}
                          </div>
                        </td>
                        <td className="mono">{cl.country}</td>
                        <td>
                          <span className={`badge ${cl.nis2_regulated ? "badge-medium" : "badge-low"}`}>
                            {cl.nis2_regulated ? "NIS2 Regulated" : "Standard"}
                          </span>
                        </td>
                        <td className="mono">{cl.open_cases}</td>
                        <td className="mono">{cl.critical_cases}</td>
                        <td className="mono">{cl.pending_approvals}</td>
                        <td>
                          <div className="inline-controls">
                            <Link to="/queue" className="btn">
                              Queue
                            </Link>
                            <Link to="/portal" className="btn">
                              Portal
                            </Link>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
