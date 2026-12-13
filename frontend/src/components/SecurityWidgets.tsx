import React, { useEffect, useState } from "react";

export function RadarEmblem({ size = 34 }: { size?: number }) {
  return (
    <span className="radar-emblem" aria-hidden="true">
      <svg width={size} height={size} viewBox="0 0 40 40" fill="none">
        <circle cx="20" cy="20" r="18" stroke="currentColor" strokeOpacity="0.22" strokeWidth="1.5" />
        <circle cx="20" cy="20" r="11" stroke="currentColor" strokeOpacity="0.22" strokeWidth="1.2" />
        <circle cx="20" cy="20" r="4" fill="var(--accent)" />
        <g className="radar-sweep">
          <path d="M20 20 L20 2 A18 18 0 0 1 35.6 11 Z" fill="var(--accent)" fillOpacity="0.25" />
          <line x1="20" y1="20" x2="20" y2="2" stroke="var(--accent)" strokeWidth="1.8" />
        </g>
      </svg>
    </span>
  );
}

export type NavIconName =
  | "overview"
  | "queue"
  | "approvals"
  | "policies"
  | "reports"
  | "portal"
  | "audit"
  | "accuracy";

export function NavIcon({ name }: { name: NavIconName }) {
  const common = {
    width: 16,
    height: 16,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 2,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true,
  };

  switch (name) {
    case "overview":
      return (
        <svg {...common}>
          <rect x="3" y="3" width="7" height="7" rx="1" />
          <rect x="14" y="3" width="7" height="7" rx="1" />
          <rect x="3" y="14" width="7" height="7" rx="1" />
          <rect x="14" y="14" width="7" height="7" rx="1" />
        </svg>
      );
    case "queue":
      return (
        <svg {...common}>
          <path d="M4 6h16M4 12h16M4 18h10" />
        </svg>
      );
    case "approvals":
      return (
        <svg {...common}>
          <path d="M9 12l2 2 4-4" />
          <circle cx="12" cy="12" r="9" />
        </svg>
      );
    case "policies":
      return (
        <svg {...common}>
          <path d="M12 3l7 4v5c0 5-3.5 8-7 9-3.5-1-7-4-7-9V7l7-4z" />
        </svg>
      );
    case "reports":
      return (
        <svg {...common}>
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
          <path d="M14 2v6h6M8 13h8M8 17h6" />
        </svg>
      );
    case "portal":
      return (
        <svg {...common}>
          <path d="M3 21h18M5 21V7l7-4 7 4v14" />
          <path d="M9 21v-6h6v6" />
        </svg>
      );
    case "audit":
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="9" />
          <path d="M12 7v5l3 3" />
        </svg>
      );
    case "accuracy":
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="9" />
          <circle cx="12" cy="12" r="4" />
          <circle cx="12" cy="12" r="1" fill="currentColor" />
        </svg>
      );
  }
}

export function ScrollProgressBar() {
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    const onScroll = () => {
      const doc = document.documentElement;
      const max = doc.scrollHeight - doc.clientHeight;
      setProgress(max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <div className="scroll-progress-track" aria-hidden="true">
      <div className="scroll-progress-fill" style={{ transform: `scaleX(${progress})` }} />
    </div>
  );
}

export function SectionRule({ label }: { label?: string }) {
  return (
    <div className="ns-hr-wrap">
      <hr className="ns-hr" />
      {label && <span className="ns-hr-label">{label}</span>}
      {label && <hr className="ns-hr" />}
    </div>
  );
}

export function StatWidget({
  label,
  value,
  help,
  tone = "default",
}: {
  label: string;
  value: string | number;
  help?: string;
  tone?: "default" | "critical" | "high" | "medium" | "ok";
}) {
  const [tilt, setTilt] = useState({ rx: 0, ry: 0 });

  const handleMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width - 0.5;
    const py = (e.clientY - rect.top) / rect.height - 0.5;
    setTilt({ rx: Number((-py * 6).toFixed(2)), ry: Number((px * 6).toFixed(2)) });
  };

  const resetTilt = () => setTilt({ rx: 0, ry: 0 });

  return (
    <div
      className={`stat-widget tone-${tone}`}
      onMouseMove={handleMove}
      onMouseLeave={resetTilt}
      style={{
        transform: `rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg)`,
      }}
    >
      <div className="kpi-label">{label}</div>
      <div className="kpi-value mono">{value}</div>
      {help && <div className="kpi-help">{help}</div>}
    </div>
  );
}

export function AccuracyRing({
  percent,
  label,
  sublabel,
}: {
  percent: number;
  label: string;
  sublabel: string;
}) {
  const clamped = Math.max(0, Math.min(100, Math.round(percent)));
  const radius = 52;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference * (1 - clamped / 100);

  return (
    <div className="card ring-widget">
      <div className="ring-svg-wrap">
        <svg width="128" height="128" viewBox="0 0 128 128" aria-hidden="true">
          <circle
            cx="64"
            cy="64"
            r={radius}
            fill="none"
            stroke="var(--border-subtle)"
            strokeWidth="10"
          />
          <circle
            cx="64"
            cy="64"
            r={radius}
            fill="none"
            stroke="var(--ok-line)"
            strokeWidth="10"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={offset}
            transform="rotate(-90 64 64)"
            style={{ transition: "stroke-dashoffset 0.5s ease" }}
          />
        </svg>
        <div className="ring-center-text">
          <span className="mono" style={{ fontSize: "1.45rem", fontWeight: 700 }}>
            {clamped}%
          </span>
          <span style={{ fontSize: "0.72rem", color: "var(--text-muted)" }}>{label}</span>
        </div>
      </div>
      <div style={{ fontSize: "0.82rem", color: "var(--text-muted)" }}>{sublabel}</div>
    </div>
  );
}

export function SeverityBar({
  critical,
  high,
  medium,
  low,
}: {
  critical: number;
  high: number;
  medium: number;
  low: number;
}) {
  const total = critical + high + medium + low;
  if (total === 0) {
    return <div className="section-intro">No active cases to chart.</div>;
  }
  const pct = (n: number) => `${(n / total) * 100}%`;

  return (
    <div className="form-stack" style={{ gap: "0.5rem" }}>
      <div className="severity-bar-track" role="img" aria-label="Case severity distribution">
        {critical > 0 && <div style={{ width: pct(critical), background: "var(--crit-line)" }} />}
        {high > 0 && <div style={{ width: pct(high), background: "var(--high-line)" }} />}
        {medium > 0 && <div style={{ width: pct(medium), background: "var(--med-line)" }} />}
        {low > 0 && <div style={{ width: pct(low), background: "var(--ok-line)" }} />}
      </div>
      <div className="severity-legend mono">
        <span>Critical: {critical}</span>
        <span>High: {high}</span>
        <span>Medium: {medium}</span>
        <span>Low: {low}</span>
      </div>
    </div>
  );
}

export function LiveCountdownWidget({
  label,
  dueAt,
}: {
  label: string;
  dueAt: string;
}) {
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const targetMs = new Date(dueAt).getTime();
  const remainingSec = Math.floor((targetMs - nowMs) / 1000);
  const abs = Math.abs(remainingSec);
  const days = Math.floor(abs / 86400);
  const hours = Math.floor((abs % 86400) / 3600);
  const mins = Math.floor((abs % 3600) / 60);
  const secs = abs % 60;
  const isOverdue = remainingSec < 0;

  return (
    <div className={`stat-widget ${isOverdue ? "tone-critical" : "tone-medium"}`}>
      <div className="kpi-label">{label}</div>
      <div className="kpi-value mono" style={{ fontSize: "1.25rem" }}>
        {isOverdue ? "OVERDUE " : ""}
        {days}d {hours}h {mins}m {secs}s
      </div>
      <div className="kpi-help mono">Due: {new Date(dueAt).toLocaleString()}</div>
    </div>
  );
}
