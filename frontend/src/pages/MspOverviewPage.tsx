import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { apiRequest, MspOverview } from "../api/client";

export function MspOverviewPage() {
  const [data, setData] = useState<MspOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [simRunning, setSimRunning] = useState(false);
  const [simMessage, setSimMessage] = useState<string | null>(null);

  const loadOverview = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<MspOverview>("/metrics/overview");
      setData(res);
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

  return (
    <div className="form-stack">
      <div className="page-header">
        <div>
          <h1>MSP Operations Overview</h1>
          <p className="page-subtitle">
            Cross-client alert posture, pending human approvals, and NIS2 reporting load.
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
            <div className="kpi-card">
              <div className="kpi-label">Protected Clients</div>
              <div className="kpi-value mono">{data.total_clients}</div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">Open / Active Cases</div>
              <div className="kpi-value mono">{data.open_cases}</div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">Critical Cases</div>
              <div className="kpi-value mono">{data.critical_cases}</div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">Pending Approvals</div>
              <div className="kpi-value mono">{data.pending_approvals}</div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">Needs Human Review</div>
              <div className="kpi-value mono">{data.needs_human_cases}</div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">Reportable (NIS2)</div>
              <div className="kpi-value mono">{data.reportable_cases}</div>
            </div>
          </div>

          <section className="card">
            <h2>Client Organizations</h2>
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
