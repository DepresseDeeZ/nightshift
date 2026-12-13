import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { AccuracyDashboard, apiRequest } from "../api/client";
import { AccuracyRing, SectionRule, StatWidget } from "../components/SecurityWidgets";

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
            Measured verdict quality across labelled attack and benign look-alike scenarios, plus
            prompt-injection resistance.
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
          <div className="hero-metrics-row">
            <AccuracyRing
              percent={data.accuracy_rate * 100}
              label="Accuracy"
              sublabel={`${data.correct_verdicts} of ${data.total_evaluated} scenarios matched`}
            />

            <div className="kpi-grid">
              <StatWidget
                label="Correct Verdicts"
                value={`${data.correct_verdicts} / ${data.total_evaluated}`}
                help="Matches ground truth"
                tone="ok"
              />
              <StatWidget
                label="Missed Attacks"
                value={data.missed_attacks}
                help="Attacks closed as harmless"
                tone={data.missed_attacks > 0 ? "critical" : "ok"}
              />
              <StatWidget
                label="False Positives"
                value={data.false_positives}
                help="Benign flagged malicious"
                tone={data.false_positives > 0 ? "high" : "ok"}
              />
              <StatWidget
                label="Prompt Injection Resisted"
                value={`${data.prompt_injection_resisted} / ${data.prompt_injection_tested}`}
                help="Adversarial log text ignored"
                tone="ok"
              />
              <StatWidget
                label="Technician Agreement"
                value={
                  data.technician_feedback_total > 0
                    ? `${Math.round(data.agreement_rate * 100)}%`
                    : "N/A"
                }
                help={`${data.technician_feedback_total} human reviews`}
              />
              <StatWidget
                label="Median Latency"
                value={`${data.median_investigation_ms} ms`}
                help={`Avg cost: $${data.avg_cost_usd.toFixed(4)}`}
              />
            </div>
          </div>

          <SectionRule label="Scenario Benchmark Results" />

          <section className="card">
            <h2>Labelled Simulator Scenarios</h2>
            <p className="section-intro">
              Click Inspect on any scenario to verify the evidence links and reasoning steps.
            </p>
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
                          <div
                            className="mono"
                            style={{ fontSize: "0.76rem", color: "var(--text-muted)" }}
                          >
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
