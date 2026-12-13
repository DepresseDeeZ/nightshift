import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { Badge } from "@/components/ui/badge";

export interface LogEntryRow {
  id: string;
  timestamp: string;
  level: string;
  source: string;
  summary: string;
  status: string;
  meta?: Array<{ label: string; value: string }>;
  payload?: unknown;
}

function levelVariant(level: string): "critical" | "high" | "medium" | "low" | "secondary" {
  const l = level.toLowerCase();
  if (l === "critical" || l === "error" || l === "denied" || l === "failed") return "critical";
  if (l === "high" || l === "warning") return "high";
  if (l === "medium" || l === "info") return "medium";
  if (l === "low" || l === "success" || l === "ok") return "low";
  return "secondary";
}

export function InteractiveLogsTable({
  rows,
  emptyText = "No log records match the current filter.",
  expandedId: controlledExpandedId,
  highlightedId,
  onToggleId,
}: {
  rows: LogEntryRow[];
  emptyText?: string;
  expandedId?: string | null;
  highlightedId?: string | null;
  onToggleId?: (id: string | null) => void;
}) {
  const [internalExpandedId, setInternalExpandedId] = useState<string | null>(null);
  const expandedId =
    controlledExpandedId !== undefined ? controlledExpandedId : internalExpandedId;

  const toggleRow = (id: string) => {
    const next = expandedId === id ? null : id;
    if (onToggleId) onToggleId(next);
    else setInternalExpandedId(next);
  };

  if (rows.length === 0) {
    return (
      <div className="rounded-lg border border-border bg-card p-8 text-center text-xs text-muted-foreground">
        {emptyText}
      </div>
    );
  }

  return (
    <div className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-card">
      {rows.map((row) => {
        const isOpen = expandedId === row.id;
        const isHighlighted = highlightedId === row.id;
        return (
          <div
            key={row.id}
            id={`event-${row.id}`}
            className={isHighlighted ? "ring-1 ring-inset ring-foreground bg-accent/40" : ""}
          >
            <button
              type="button"
              aria-expanded={isOpen}
              onClick={() => toggleRow(row.id)}
              className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-muted/60 min-h-11"
            >
              <ChevronDown
                className={`h-4 w-4 shrink-0 text-muted-foreground transition-transform ${
                  isOpen ? "rotate-180" : ""
                }`}
                aria-hidden="true"
              />
              <Badge variant={levelVariant(row.level)} className="shrink-0">
                {row.level}
              </Badge>
              <time className="hidden w-36 shrink-0 font-mono text-xs text-muted-foreground tabular-nums sm:block">
                {new Date(row.timestamp).toLocaleString()}
              </time>
              <span className="shrink-0 font-mono text-xs font-medium text-foreground">
                {row.source}
              </span>
              <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">
                {row.summary}
              </span>
              <span className="shrink-0 font-mono text-xs text-muted-foreground">
                {row.status}
              </span>
            </button>

            {isOpen ? (
              <div className="border-t border-border bg-muted/40 px-4 py-3.5 text-xs">
                <div className="mb-3 font-mono text-foreground break-words">
                  {row.summary}
                </div>
                {row.meta && row.meta.length > 0 ? (
                  <div className="mb-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
                    {row.meta.map((m) => (
                      <div key={m.label} className="rounded border border-border bg-background px-3 py-2">
                        <div className="text-[11px] text-muted-foreground">{m.label}</div>
                        <div className="font-mono text-xs text-foreground break-all">{m.value}</div>
                      </div>
                    ))}
                  </div>
                ) : null}
                {row.payload !== undefined ? (
                  <pre className="max-h-64 overflow-auto rounded border border-border bg-background p-3 font-mono text-[11px] text-muted-foreground">
                    {JSON.stringify(row.payload, null, 2)}
                  </pre>
                ) : null}
              </div>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}
