import { useEffect, useMemo, useState } from "react";

export type NavIconName =
  | "overview"
  | "queue"
  | "approvals"
  | "policies"
  | "reports"
  | "portal"
  | "audit"
  | "accuracy"
  | "search"
  | "shield"
  | "sun"
  | "moon"
  | "menu";

export function RadarEmblem({ size = 22 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <rect
        x="2"
        y="2"
        width="20"
        height="20"
        rx="6"
        stroke="currentColor"
        strokeWidth="1.5"
      />
      <circle cx="12" cy="12" r="5" stroke="currentColor" strokeWidth="1.4" />
      <circle cx="12" cy="12" r="1.6" fill="var(--accent-emerald)" />
      <path
        d="M12 7V4M12 20v-3M7 12H4M20 12h-3"
        stroke="currentColor"
        strokeWidth="1.3"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function NavIcon({ name, size = 15 }: { name: NavIconName; size?: number }) {
  const common = {
    width: size,
    height: size,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.7,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true as const,
  };

  switch (name) {
    case "overview":
      return (
        <svg {...common}>
          <rect x="3" y="3" width="7" height="7" rx="1.5" />
          <rect x="14" y="3" width="7" height="7" rx="1.5" />
          <rect x="3" y="14" width="7" height="7" rx="1.5" />
          <rect x="14" y="14" width="7" height="7" rx="1.5" />
        </svg>
      );
    case "queue":
      return (
        <svg {...common}>
          <path d="M4 6h16M4 12h16M4 18h10" />
          <circle cx="19" cy="18" r="2" />
        </svg>
      );
    case "approvals":
      return (
        <svg {...common}>
          <path d="M9 12l2 2 4-4" />
          <path d="M12 3l7 3v6c0 4.5-3 8-7 9-4-1-7-4.5-7-9V6l7-3z" />
        </svg>
      );
    case "policies":
      return (
        <svg {...common}>
          <path d="M4 7h10M18 7h2M4 12h4M12 12h8M4 17h12M20 17h0" />
          <circle cx="16" cy="7" r="2" />
          <circle cx="10" cy="12" r="2" />
          <circle cx="18" cy="17" r="2" />
        </svg>
      );
    case "reports":
      return (
        <svg {...common}>
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
          <path d="M14 2v6h6M8 13h8M8 17h5" />
        </svg>
      );
    case "portal":
      return (
        <svg {...common}>
          <rect x="3" y="4" width="18" height="14" rx="2" />
          <path d="M8 21h8M12 18v3" />
        </svg>
      );
    case "audit":
      return (
        <svg {...common}>
          <path d="M12 8v4l3 2" />
          <circle cx="12" cy="12" r="9" />
        </svg>
      );
    case "accuracy":
      return (
        <svg {...common}>
          <path d="M3 17l5-5 4 4 8-9" />
          <path d="M16 7h4v4" />
        </svg>
      );
    case "search":
      return (
        <svg {...common}>
          <circle cx="11" cy="11" r="7" />
          <path d="M20 20l-3.5-3.5" />
        </svg>
      );
    case "shield":
      return (
        <svg {...common}>
          <path d="M12 3l7 3v6c0 4.5-3 8-7 9-4-1-7-4.5-7-9V6l7-3z" />
        </svg>
      );
    case "sun":
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
        </svg>
      );
    case "moon":
      return (
        <svg {...common}>
          <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
        </svg>
      );
    case "menu":
      return (
        <svg {...common}>
          <path d="M4 7h16M4 12h16M4 17h16" />
        </svg>
      );
  }
}

export function ScrollProgressBar() {
  const [pct, setPct] = useState(0);

  useEffect(() => {
    const onScroll = () => {
      const doc = document.documentElement;
      const max = doc.scrollHeight - doc.clientHeight;
      setPct(max > 0 ? Math.min(100, Math.round((doc.scrollTop / max) * 100)) : 0);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <div className="scroll-progress-track" aria-hidden="true">
      <div className="scroll-progress-fill" style={{ width: `${pct}%` }} />
    </div>
  );
}

export function SectionRule({ label }: { label: string }) {
  return (
    <div className="section-rule">
      <span className="section-rule-label">{label}</span>
      <span className="section-rule-line" />
    </div>
  );
}

export function StatusDot({
  tone = "muted",
  label,
}: {
  tone?: "emerald" | "violet" | "amber" | "red" | "muted";
  label: string;
}) {
  return (
    <span className="status-dot">
      <span className={`status-dot-circle ${tone}`} />
      <span>{label}</span>
    </span>
  );
}

const AVATAR_TONES = ["emerald", "violet", "amber", "red", "neutral"] as const;

export function ClientAvatar({
  name,
  tone,
}: {
  name: string;
  tone?: (typeof AVATAR_TONES)[number];
}) {
  const initials = useMemo(() => {
    const parts = name.trim().split(/\s+/);
    if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
    return name.slice(0, 2).toUpperCase();
  }, [name]);

  const resolvedTone = useMemo(() => {
    if (tone) return tone;
    let hash = 0;
    for (let i = 0; i < name.length; i += 1) hash += name.charCodeAt(i);
    return AVATAR_TONES[hash % AVATAR_TONES.length];
  }, [name, tone]);

  return (
    <span className={`client-avatar ${resolvedTone}`} title={name}>
      {initials}
    </span>
  );
}

export interface KpiCellProps {
  label: string;
  value: string | number;
  sub?: string;
  delta?: string;
  deltaTone?: "positive" | "negative" | "neutral";
  sparkSeed?: number[];
}

export function KpiCell({
  label,
  value,
  sub,
  delta,
  deltaTone = "neutral",
  sparkSeed = [18, 22, 19, 26, 24, 30, 28, 34],
}: KpiCellProps) {
  const { linePath, areaPath } = useMemo(() => {
    const pts = sparkSeed.length >= 2 ? sparkSeed : [10, 14, 12, 18];
    const min = Math.min(...pts);
    const max = Math.max(...pts);
    const range = max - min || 1;
    const coords = pts.map((v, idx) => {
      const x = (idx / (pts.length - 1)) * 200;
      const y = 38 - ((v - min) / range) * 26;
      return { x, y };
    });
    const line = coords
      .map((p, i) => `${i === 0 ? "M" : "L"}${p.x.toFixed(1)},${p.y.toFixed(1)}`)
      .join(" ");
    const area = `${line} L200,44 L0,44 Z`;
    return { linePath: line, areaPath: area };
  }, [sparkSeed]);

  return (
    <div className="kpi-cell">
      <div className="kpi-cell-top">
        <span className="kpi-label">{label}</span>
        {delta ? <span className={`kpi-delta ${deltaTone}`}>{delta}</span> : null}
      </div>
      <div className="kpi-value">{value}</div>
      {sub ? <div className="kpi-sub">{sub}</div> : null}
      <svg
        className="kpi-sparkline"
        viewBox="0 0 200 44"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <path d={areaPath} fill="var(--spark-fill)" />
        <path d={linePath} fill="none" stroke="var(--spark-stroke)" strokeWidth="1.4" />
      </svg>
    </div>
  );
}

export function KpiStrip({ children }: { children: React.ReactNode }) {
  return <div className="kpi-strip">{children}</div>;
}

export interface BreakdownSegment {
  label: string;
  count: number;
  color: string;
}

export function SegmentedBreakdown({ segments }: { segments: BreakdownSegment[] }) {
  const total = segments.reduce((acc, s) => acc + s.count, 0) || 1;
  return (
    <>
      <div className="seg-bar" role="img" aria-label="Telemetry distribution bar">
        {segments.map((seg) => {
          const pct = Math.max(seg.count > 0 ? 4 : 0, (seg.count / total) * 100);
          return (
            <div
              key={seg.label}
              className="seg-bar-slice"
              style={{ width: `${pct}%`, background: seg.color }}
              title={`${seg.label}: ${seg.count}`}
            />
          );
        })}
      </div>
      <div className="breakdown-grid">
        {segments.map((seg) => {
          const pct = Math.round((seg.count / total) * 100);
          return (
            <div className="breakdown-col" key={seg.label}>
              <div className="breakdown-pct">{pct}%</div>
              <div className="breakdown-label">
                <span
                  className="status-dot-circle"
                  style={{ background: seg.color }}
                />
                <span>{seg.label}</span>
              </div>
              <div className="breakdown-count">{seg.count}</div>
            </div>
          );
        })}
      </div>
    </>
  );
}

export interface GlobeTag {
  label: string;
  value: string | number;
  tone: "violet" | "emerald" | "amber" | "red";
  style: React.CSSProperties;
}

export function ThreatGlobeWidget({ tags }: { tags?: GlobeTag[] }) {
  const dots = useMemo(() => {
    const pts: Array<{ cx: number; cy: number; r: number; fill: string }> = [];
    const cx0 = 120;
    const cy0 = 120;
    const radius = 92;
    for (let lat = -75; lat <= 75; lat += 15) {
      const latRad = (lat * Math.PI) / 180;
      const ringR = Math.cos(latRad) * radius;
      const y = cy0 + Math.sin(latRad) * radius;
      const step = Math.max(16, Math.round(24 / Math.max(0.35, Math.cos(latRad))));
      for (let lon = 0; lon < 360; lon += step) {
        const lonRad = (lon * Math.PI) / 180;
        const x = cx0 + Math.sin(lonRad) * ringR;
        const depth = Math.cos(lonRad);
        if (depth < -0.1) continue;
        let fill = "var(--globe-dot)";
        let r = 1.6 + depth * 1.1;
        if (lat >= 0 && lat <= 35 && lon >= 25 && lon <= 95) {
          fill = "var(--accent-violet)";
          r = 2.4;
        } else if (lat >= -30 && lat <= 15 && lon >= 240 && lon <= 310) {
          fill = "var(--accent-emerald)";
          r = 2.3;
        } else if (lat <= -30 && lon >= 110 && lon <= 170) {
          fill = "var(--accent-amber)";
          r = 2.2;
        }
        pts.push({ cx: Number(x.toFixed(1)), cy: Number(y.toFixed(1)), r: Number(r.toFixed(1)), fill });
      }
    }
    return pts;
  }, []);

  return (
    <div className="globe-panel">
      <svg
        className="globe-svg"
        viewBox="0 0 240 240"
        aria-label="Global threat telemetry matrix"
      >
        <circle
          cx="120"
          cy="120"
          r="94"
          fill="none"
          stroke="var(--border-hairline)"
          strokeWidth="1"
        />
        <ellipse
          cx="120"
          cy="120"
          rx="94"
          ry="34"
          fill="none"
          stroke="var(--border-hairline)"
          strokeDasharray="3 4"
        />
        <g className="globe-orbit-group">
          {dots.map((d, idx) => (
            <circle key={idx} cx={d.cx} cy={d.cy} r={d.r} fill={d.fill} />
          ))}
        </g>
      </svg>
      {(tags || []).map((t) => (
        <div key={t.label} className="globe-tag" style={t.style}>
          <span className={`status-dot-circle ${t.tone}`} />
          <span>{t.label}</span>
          <span className="mono">{t.value}</span>
        </div>
      ))}
    </div>
  );
}

export function StatWidget({
  label,
  value,
  sub,
  tone,
}: {
  label: string;
  value: string | number;
  sub?: string;
  tone?: "emerald" | "violet" | "amber" | "red" | "muted";
}) {
  return (
    <div className="stat-widget">
      <div className="stat-widget-top">
        <span>{label}</span>
        {tone ? <span className={`status-dot-circle ${tone}`} /> : null}
      </div>
      <div className="stat-widget-value">{value}</div>
      {sub ? <div className="stat-widget-sub">{sub}</div> : null}
    </div>
  );
}

export function AccuracyRing({
  rate,
  label,
}: {
  rate: number;
  label?: string;
}) {
  const clamped = Math.max(0, Math.min(100, rate));
  const r = 38;
  const c = 2 * Math.PI * r;
  const offset = c - (clamped / 100) * c;

  return (
    <div className="ring-widget">
      <svg className="ring-svg" viewBox="0 0 96 96" aria-label={`Accuracy ${clamped}%`}>
        <circle className="ring-track" cx="48" cy="48" r={r} />
        <circle
          className="ring-fill"
          cx="48"
          cy="48"
          r={r}
          strokeDasharray={c}
          strokeDashoffset={offset}
        />
      </svg>
      <div>
        <div className="kpi-value">{clamped.toFixed(1)}%</div>
        <div className="kpi-sub">{label || "Eval accuracy"}</div>
      </div>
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
  return (
    <SegmentedBreakdown
      segments={[
        { label: "Critical", count: critical, color: "var(--accent-red)" },
        { label: "High", count: high, color: "var(--accent-amber)" },
        { label: "Medium", count: medium, color: "var(--accent-violet)" },
        { label: "Low", count: low, color: "var(--accent-emerald)" },
      ]}
    />
  );
}

export function LiveCountdownWidget({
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
    <div className="stat-widget">
      <div className="stat-widget-top">
        <span>{label}</span>
        <span className={`status-dot-circle ${overdue ? "red" : hours < 6 ? "amber" : "emerald"}`} />
      </div>
      <div className="stat-widget-value mono" style={{ fontSize: "20px" }}>
        {overdue ? `-${hours}h ${mins}m` : `${hours}h ${mins}m`}
      </div>
      <div className="stat-widget-sub">
        {overdue ? "Deadline elapsed" : "Remaining until SLA"}
      </div>
    </div>
  );
}
