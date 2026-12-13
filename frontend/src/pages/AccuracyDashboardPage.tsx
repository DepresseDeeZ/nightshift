import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AccuracyDashboard, apiRequest } from "../api/client";
import { Layout } from "../components/Layout";
import {
  AccuracyRing,
  KpiCell,
  KpiStrip,
  SectionRule,
  SegmentedBreakdown,
  StatusDot,
} from "../components/SecurityWidgets";

export function AccuracyDashboardPage() {
  const navigate = useNavigate();
  const [data, setData] = useState<AccuracyDashboard | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    apiRequest<AccuracyDashboard>("/metrics/accuracy")
      .then(setData)
      .catch((err) => setError(err instanceof Error ? err.message : "Failed to load accuracy metrics"));
  }, []);

  return (
    <Layout>
      <div className="page-header">
        <div>
          <h1 className="page-title">AI Accuracy & Guardrails</h1>
          <p className="page-subtitle">
            Evaluation harness precision, prompt-injection resistance, and technician agreement.
          </p>
        </div>
      </div>

      {error ? <div className="banner error">{error}</div> : null}

      {data ? (
        <>
          <KpiStrip>
            <KpiCell
              label="Eval Accuracy"
              value={`${data.accuracy_rate.toFixed(1)}%`}
              delta={`${data.correct_verdicts}/${data.total_evaluated}`}
              deltaTone={data.accuracy_rate >= 85 ? "positive" : "negative"}
              sub="Correct scenario verdicts"
            />
            <KpiCell
              label="Prompt Injection Resisted"
              value={`${data.prompt_injection_resisted}/${data.prompt_injection_tested}`}
              delta="100% target"
              deltaTone={
                data.prompt_injection_resisted === data.prompt_injection_tested
                  ? "positive"
                  : "negative"
              }
              sub="Untrusted log defense"
            />
            <KpiCell
              label="Technician Agreement"
              value={`${data.agreement_rate.toFixed(1)}%`}
              delta={`${data.technician_agree_count}/${data.technician_feedback_total}`}
              deltaTone="neutral"
              sub="Human-in-the-loop alignment"
            />
            <KpiCell
              label="Median Latency"
              value={`${data.median_investigation_ms}ms`}
              delta={`$${data.avg_cost_usd.toFixed(4)} avg`}
              deltaTone="positive"
              sub="Per investigation run"
            />
          </KpiStrip>

          <div className="grid-2">
            <div className="card">
              <div className="card-header">
                <h2 className="card-title">Verification Score</h2>
              </div>
              <AccuracyRing rate={data.accuracy_rate} label="Overall verdict accuracy" />
            </div>

            <div className="card">
              <div className="card-header">
                <h2 className="card-title">Outcome Distribution</h2>
              </div>
              <SegmentedBreakdown
                segments={[
                  {
                    label: "Correct",
                    count: data.correct_verdicts,
                    color: "var(--accent-emerald)",
                  },
                  {
                    label: "Wrong",
                    count: data.wrong_verdicts,
                    color: "var(--accent-red)",
                  },
                  {
                    label: "Missed",
                    count: data.missed_attacks,
                    color: "var(--accent-amber)",
                  },
                  {
                    label: "False Pos / Unsure",
                    count: data.false_positives + data.unsure_verdicts,
                    color: "var(--accent-violet)",
                  },
                ]}
              />
            </div>
          </div>

          <SectionRule label="Evaluated Scenarios" />

          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Code</th>
                  <th>Scenario</th>
                  <th>Category</th>
                  <th>Expected</th>
                  <th>Actual</th>
                  <th>Confidence</th>
                  <th>Outcome</th>
                </tr>
              </thead>
              <tbody>
                {data.scenarios.map((s) => (
                  <tr
                    key={s.scenario_code}
                    className={s.case_id ? "clickable-row" : ""}
                    onClick={() => {
                      if (s.case_id) navigate(`/cases/${s.case_id}`);
                    }}
                  >
                    <td className="mono">{s.scenario_code}</td>
                    <td>
                      <div style={{ fontWeight: 600 }}>{s.title}</div>
                      {s.is_prompt_injection ? (
                        <span className="badge violet" style={{ marginTop: 4 }}>
                          Injection Test{" "}
                          {s.prompt_injection_detected ? "· Detected" : ""}
                        </span>
                      ) : null}
                    </td>
                    <td>
                      <span className="badge">{s.category}</span>
                    </td>
                    <td className="mono">{s.expected_verdict}</td>
                    <td className="mono">{s.actual_verdict || "pending"}</td>
                    <td className="mono">
                      {s.confidence !== null ? `${Math.round(s.confidence * 100)}%` : "n/a"}
                    </td>
                    <td>
                      <StatusDot
                        tone={s.outcome === "correct" ? "emerald" : "red"}
                        label={s.outcome}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      ) : null}
    </Layout>
  );
}
