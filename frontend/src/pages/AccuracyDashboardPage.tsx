import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AccuracyDashboard, apiRequest } from "@/api/client";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { ErrorBanner, OutcomeBar, StatusIndicator } from "@/components/SecurityWidgets";

export function AccuracyDashboardPage() {
  const navigate = useNavigate();
  const [data, setData] = useState<AccuracyDashboard | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadAccuracy = () => {
    setLoading(true);
    setError("");
    apiRequest<AccuracyDashboard>("/metrics/accuracy")
      .then(setData)
      .catch((err) =>
        setError(err instanceof Error ? err.message : "Failed to load accuracy metrics")
      )
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadAccuracy();
  }, []);

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">
          AI Accuracy & Guardrails
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Evaluation precision, prompt-injection resistance, and technician agreement.
        </p>
      </div>

      {error ? <ErrorBanner message={error} onRetry={loadAccuracy} /> : null}

      {loading && !data ? (
        <Card>
          <CardContent className="p-8 text-xs text-muted-foreground">
            Loading evaluation metrics...
          </CardContent>
        </Card>
      ) : null}

      {data ? (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Card>
              <CardContent className="p-4">
                <div className="text-xs text-muted-foreground">Eval Accuracy</div>
                <div className="mt-1 text-2xl font-semibold tabular-nums text-foreground">
                  {data.accuracy_rate.toFixed(1)}%
                </div>
                <div className="mt-1 font-mono text-xs text-muted-foreground">
                  {data.correct_verdicts}/{data.total_evaluated} correct
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <div className="text-xs text-muted-foreground">Injection Resisted</div>
                <div className="mt-1 text-2xl font-semibold tabular-nums text-foreground">
                  {data.prompt_injection_resisted}/{data.prompt_injection_tested}
                </div>
                <div className="mt-1 text-xs text-muted-foreground">Untrusted log defense</div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <div className="text-xs text-muted-foreground">Tech Agreement</div>
                <div className="mt-1 text-2xl font-semibold tabular-nums text-foreground">
                  {data.agreement_rate.toFixed(1)}%
                </div>
                <div className="mt-1 font-mono text-xs text-muted-foreground">
                  {data.technician_agree_count}/{data.technician_feedback_total} feedback
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <div className="text-xs text-muted-foreground">Median Latency</div>
                <div className="mt-1 text-2xl font-semibold tabular-nums text-foreground">
                  {data.median_investigation_ms}ms
                </div>
                <div className="mt-1 font-mono text-xs text-muted-foreground">
                  ${data.avg_cost_usd.toFixed(4)} avg cost
                </div>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Evaluation Outcomes</CardTitle>
            </CardHeader>
            <CardContent>
              <OutcomeBar
                segments={[
                  {
                    label: "Correct",
                    count: data.correct_verdicts,
                    barClass: "bg-emerald-500",
                    dotClass: "bg-emerald-500",
                  },
                  {
                    label: "Wrong",
                    count: data.wrong_verdicts,
                    barClass: "bg-red-500",
                    dotClass: "bg-red-500",
                  },
                  {
                    label: "Missed",
                    count: data.missed_attacks,
                    barClass: "bg-[#E78A53]",
                    dotClass: "bg-[#E78A53]",
                  },
                  {
                    label: "False Pos / Unsure",
                    count: data.false_positives + data.unsure_verdicts,
                    barClass: "bg-zinc-400",
                    dotClass: "bg-zinc-400",
                  },
                ]}
              />
            </CardContent>
          </Card>

          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>Code</TableHead>
                <TableHead>Scenario</TableHead>
                <TableHead>Category</TableHead>
                <TableHead>Expected</TableHead>
                <TableHead>Actual</TableHead>
                <TableHead>Confidence</TableHead>
                <TableHead>Outcome</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.scenarios.map((s) => (
                <TableRow
                  key={s.scenario_code}
                  className={s.case_id ? "cursor-pointer" : ""}
                  onClick={() => {
                    if (s.case_id) navigate(`/cases/${s.case_id}`);
                  }}
                >
                  <TableCell className="font-mono text-xs">{s.scenario_code}</TableCell>
                  <TableCell>
                    <div className="font-medium text-foreground">{s.title}</div>
                    {s.is_prompt_injection ? (
                      <Badge variant="high" className="mt-1">
                        Injection Test {s.prompt_injection_detected ? "· Detected" : ""}
                      </Badge>
                    ) : null}
                  </TableCell>
                  <TableCell>
                    <Badge variant="outline">{s.category}</Badge>
                  </TableCell>
                  <TableCell className="font-mono text-xs">{s.expected_verdict}</TableCell>
                  <TableCell className="font-mono text-xs">{s.actual_verdict || "pending"}</TableCell>
                  <TableCell className="font-mono text-xs tabular-nums">
                    {s.confidence !== null ? `${Math.round(s.confidence * 100)}%` : "n/a"}
                  </TableCell>
                  <TableCell>
                    <StatusIndicator
                      tone={s.outcome === "correct" ? "success" : "critical"}
                      label={s.outcome}
                    />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </>
      ) : null}
    </div>
  );
}
