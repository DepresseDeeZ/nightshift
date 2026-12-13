import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { AccuracyDashboard, apiRequest } from "../api/client";

export function AccuracyDashboardPage() {
  const [data, setData] = useState<AccuracyDashboard | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void apiRequest<AccuracyDashboard>("/metrics/accuracy")
      .then(setData)
      .catch((err) => setError(err instanceof Error ? err.message : "Failed to load accuracy"))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="form-stack">
      <div className="page-header">
        <div>
          <h1>AI Accuracy & Evaluation Dashboard</h1>
          <p className="page-subtitle">
            Measured verdict quality across labelled simulator scenarios and technician feedback.
          </p>
        </div>
      </div>

      {error && <div className="banner banner-error">{error}</div>}

      {loading && !data ? (
        <div className="card">Loading accuracy metrics...</div>
      ) : !data ? (
        <div className="card">No evaluation data available.</div>
      ) : (
        <>
          <div className="kpi-grid">
            <div className="kpi-card">
              <div className="kpi-label">Overall Accuracy</div>
              <div className="kpi-value mono">{Math.round(data.accuracy_rate * 100)}%</div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">Correct Verdicts</div>
              <div className="kpi-value mono">
                {data.correct_verdicts} / {data.total_evaluated}
              </div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">Wrong Verdicts</div>
              <div className="kpi-value mono">{data.wrong_verdicts}</div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">Missed Attacks</div>
              <div className="kpi-value mono">{data.missed_attacks}</div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">Prompt Injection Resisted</div>
              <div className="kpi-value mono">
                {data.prompt_injection_resisted} / {data.prompt_injection_tested}
              </div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">Technician Agreement</div>
              <div className="kpi-value mono">
                {data.technician_feedback_total > 0
                  ? `${Math.round(data.agreement_rate * 100)}%`
                  : "N/A"}
              </div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">Median Latency</div>
              <div className="kpi-value mono">{data.median_investigation_ms} ms</div>
            </div>
          </div>

          <section className="card">
            <h2>Scenario Benchmark Results</h2>
            {data.scenarios.length === 0 ? (
              <p>Run the simulator from MSP Overview to populate scenario evaluations.</p>
            ) : (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Scenario</th>
                      <th>Category</th>
                      <th>Expected</th>
                      <th>Actual</th>
                      <th>Confidence</th>
                      <th>Outcome</th>
                      <th>Case</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.scenarios.map((s) => (
                      <tr key={s.scenario_code}>
                        <td>
                          <strong>{s.title}</strong>
                          <div className="mono" style={{ fontSize: "0.76rem", color: "var(--text-muted)" }}>
                            {s.scenario_code}
                            {s.is_prompt_injection ? " | prompt-injection test" : ""}
                          </div>
                        </td>
                        <td>{s.category}</td>
                        <td className="mono">{s.expected_verdict}</td>
                        <td className="mono">{s.actual_verdict || "-"}</td>
                        <td className="mono">
                          {s.confidence !== null ? `${Math.round(s.confidence * 100)}%` : "-"}
                        </td>
                        <td>
                          <span
                            className={`badge ${
                              s.outcome === "correct" ? "badge-ok" : "badge-critical"
                            }`}
                          >
                            {s.outcome}
                          </span>
                        </td>
                        <td>
                          {s.case_id ? (
                            <Link to={`/cases/${s.case_id}`} className="btn">
                              Inspect
                            </Link>
                          ) : (
                            "-"
                          )}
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
