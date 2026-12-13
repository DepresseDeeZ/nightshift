import { useEffect, useState } from "react";
import { AlertCircle, CheckCircle2, Clock } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

export function SeverityBadge({ severity }: { severity: string }) {
  const s = severity.toLowerCase();
  const variant =
    s === "critical"
      ? "critical"
      : s === "high"
      ? "high"
      : s === "medium"
      ? "medium"
      : s === "low"
      ? "low"
      : "secondary";

  return <Badge variant={variant}>{severity}</Badge>;
}

export function StatusIndicator({
  tone = "neutral",
  label,
}: {
  tone?: "success" | "warning" | "critical" | "neutral";
  label: string;
}) {
  const dotClass =
    tone === "success"
      ? "bg-emerald-600 dark:bg-emerald-400"
      : tone === "warning"
      ? "bg-orange-600 dark:bg-[#E78A53]"
      : tone === "critical"
      ? "bg-red-600 dark:bg-red-400"
      : "bg-zinc-500 dark:bg-zinc-400";

  return (
    <span className="inline-flex items-center gap-2 text-xs font-medium text-foreground whitespace-nowrap">
      <span className={`h-2 w-2 rounded-full shrink-0 ${dotClass}`} aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}

export function LiveCountdownCard({
  dueAt,
  label,
}: {
  dueAt: string;
  label: string;
}) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 30000);
    return () => window.clearInterval(id);
  }, []);

  const diffMs = new Date(dueAt).getTime() - now;
  const hours = Math.floor(Math.abs(diffMs) / 3600000);
  const mins = Math.floor((Math.abs(diffMs) % 3600000) / 60000);
  const overdue = diffMs < 0;

  return (
    <Card>
      <CardContent className="p-4 flex flex-col gap-1.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-muted-foreground">{label}</span>
          <Clock
            className={`h-3.5 w-3.5 ${
              overdue
                ? "text-red-600 dark:text-red-400"
                : hours < 6
                ? "text-orange-600 dark:text-[#E78A53]"
                : "text-emerald-600 dark:text-emerald-400"
            }`}
            aria-hidden="true"
          />
        </div>
        <div className="font-mono text-xl font-semibold tabular-nums text-foreground">
          {overdue ? `-${hours}h ${mins}m` : `${hours}h ${mins}m`}
        </div>
        <div className="text-xs text-muted-foreground">
          {overdue ? "Deadline passed" : `Due ${new Date(dueAt).toLocaleString()}`}
        </div>
      </CardContent>
    </Card>
  );
}

export interface OutcomeSegment {
  label: string;
  count: number;
  barClass: string;
  dotClass: string;
}

export function OutcomeBar({ segments }: { segments: OutcomeSegment[] }) {
  const total = segments.reduce((sum, s) => sum + s.count, 0) || 1;
  return (
    <div className="flex flex-col gap-3">
      <div
        className="flex h-2.5 w-full gap-1 overflow-hidden rounded-full bg-muted"
        role="img"
        aria-label="Outcome breakdown bar"
      >
        {segments.map((seg) => {
          if (seg.count <= 0) return null;
          const pct = Math.max(4, (seg.count / total) * 100);
          return (
            <div
              key={seg.label}
              className={`h-full rounded-full ${seg.barClass}`}
              style={{ width: `${pct}%` }}
              title={`${seg.label}: ${seg.count}`}
            />
          );
        })}
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {segments.map((seg) => {
          const pct = Math.round((seg.count / total) * 100);
          return (
            <div key={seg.label} className="flex flex-col gap-0.5 border-l border-border pl-3 first:border-l-0 first:pl-0">
              <div className="text-lg font-semibold tabular-nums text-foreground">{pct}%</div>
              <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <span className={`h-2 w-2 rounded-full ${seg.dotClass}`} aria-hidden="true" />
                <span>{seg.label}</span>
              </div>
              <div className="font-mono text-xs text-muted-foreground tabular-nums">{seg.count}</div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function EmptyState({
  title,
  description,
  actionLabel,
  onAction,
}: {
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <Card>
      <CardContent className="p-8 flex flex-col items-start gap-2">
        <div className="text-sm font-semibold text-foreground">{title}</div>
        <p className="text-xs text-muted-foreground max-w-md">{description}</p>
        {actionLabel && onAction ? (
          <Button size="sm" variant="outline" className="mt-2" onClick={onAction}>
            {actionLabel}
          </Button>
        ) : null}
      </CardContent>
    </Card>
  );
}

export function ErrorBanner({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-red-500/35 bg-red-500/10 px-4 py-3 text-xs text-red-700 dark:text-red-400"
    >
      <div className="flex items-center gap-2">
        <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span>{message}</span>
      </div>
      {onRetry ? (
        <Button size="sm" variant="outline" onClick={onRetry}>
          Retry
        </Button>
      ) : null}
    </div>
  );
}

export function SuccessBanner({ message }: { message: string }) {
  return (
    <div
      role="status"
      className="flex items-center gap-2 rounded-md border border-emerald-500/35 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-700 dark:text-emerald-400"
    >
      <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
      <span>{message}</span>
    </div>
  );
}
