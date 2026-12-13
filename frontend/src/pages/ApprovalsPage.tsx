import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ActionRequestItem, apiRequest } from "@/api/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  EmptyState,
  ErrorBanner,
  StatusIndicator,
  SuccessBanner,
} from "@/components/SecurityWidgets";

const APPROVAL_TABS = [
  { key: "pending_approval", label: "Pending" },
  { key: "executed", label: "Executed" },
  { key: "rejected", label: "Rejected" },
  { key: "all", label: "All" },
];

export function ApprovalsPage() {
  const navigate = useNavigate();
  const [items, setItems] = useState<ActionRequestItem[]>([]);
  const [statusFilter, setStatusFilter] = useState("pending_approval");
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const loadApprovals = async () => {
    setLoading(true);
    setError("");
    try {
      const qs =
        statusFilter && statusFilter !== "all"
          ? `?status=${encodeURIComponent(statusFilter)}`
          : "";
      const res = await apiRequest<ActionRequestItem[]>(`/approvals${qs}`);
      setItems(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load approval queue");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadApprovals();
  }, [statusFilter]);

  const decide = async (id: string, action: "approve" | "reject") => {
    setBusyId(id);
    setError("");
    setSuccess("");
    try {
      await apiRequest(`/actions/${id}/${action}`, {
        method: "POST",
        body: JSON.stringify({ note: notes[id] || `${action}d in Approval Queue` }),
      });
      setSuccess(`Containment action ${action}d.`);
      await loadApprovals();
    } catch (err) {
      setError(err instanceof Error ? err.message : `Failed to ${action} action`);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">
          Containment Approvals
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Review and approve identity, endpoint, and mail-rule containment requests.
        </p>
      </div>

      {error ? <ErrorBanner message={error} onRetry={loadApprovals} /> : null}
      {success ? <SuccessBanner message={success} /> : null}

      <Tabs value={statusFilter} onValueChange={setStatusFilter}>
        <TabsList>
          {APPROVAL_TABS.map((t) => (
            <TabsTrigger key={t.key} value={t.key}>
              {t.label}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      {loading ? (
        <Card>
          <CardContent className="p-8 text-xs text-muted-foreground">
            Loading containment requests...
          </CardContent>
        </Card>
      ) : items.length === 0 ? (
        <EmptyState
          title="No requests in this status"
          description="Switch tabs to inspect executed or rejected actions, or open the queue to run an investigation."
          actionLabel="View all requests"
          onAction={() => setStatusFilter("all")}
        />
      ) : (
        <div className="flex flex-col gap-3">
          {items.map((item) => (
            <Card key={item.id}>
              <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-2">
                <div>
                  <CardTitle>
                    {item.action_type} · <span className="font-mono">{item.target}</span>
                  </CardTitle>
                  <CardDescription>
                    Policy: {item.policy_mode_snapshot} · Requested by {item.requested_by} ·{" "}
                    {new Date(item.created_at).toLocaleString()}
                  </CardDescription>
                </div>
                <div className="flex items-center gap-2">
                  {item.is_simulated ? <Badge variant="secondary">Simulated</Badge> : null}
                  <StatusIndicator
                    tone={
                      item.status === "pending_approval" || item.status === "pending"
                        ? "warning"
                        : item.status === "rejected"
                        ? "critical"
                        : "success"
                    }
                    label={item.status}
                  />
                </div>
              </CardHeader>

              <CardContent className="flex flex-col gap-3">
                <p className="text-sm text-foreground">{item.reason}</p>
                <div className="font-mono text-xs text-muted-foreground">
                  Evidence IDs: {item.evidence_event_ids.join(", ") || "none"}
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => navigate(`/cases/${item.case_id}`)}
                  >
                    Inspect Case
                  </Button>
                  {item.status === "pending_approval" || item.status === "pending" ? (
                    <>
                      <Input
                        className="flex-1 min-w-[200px]"
                        placeholder="Decision note..."
                        value={notes[item.id] || ""}
                        onChange={(e) =>
                          setNotes((prev) => ({ ...prev, [item.id]: e.target.value }))
                        }
                      />
                      <Button
                        size="sm"
                        variant="destructive"
                        disabled={busyId === item.id}
                        onClick={() => decide(item.id, "reject")}
                      >
                        Reject
                      </Button>
                      <Button
                        size="sm"
                        variant="default"
                        disabled={busyId === item.id}
                        onClick={() => decide(item.id, "approve")}
                      >
                        Approve
                      </Button>
                    </>
                  ) : item.decision_note ? (
                    <span className="text-xs text-muted-foreground">
                      Note: {item.decision_note}
                    </span>
                  ) : null}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
