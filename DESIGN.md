# NightShift Design System (Inspora / Walbox Monochrome Obsidian)

## Visual Direction
Monochrome obsidian SOC workspace inspired by `app.walbox.io` and `inspora.design`: whisper-quiet matte surfaces, crisp 1px hairline borders, high-contrast neutral typography, and disciplined semantic data accents reserved strictly for telemetry, severity, and verification states.

## Color Tokens

### Dark Mode (Default — Monochrome Obsidian)
- **Sidebar / Rail:** `#0A0A0B` (`--bg-sidebar`)
- **Canvas:** `#0E0E10` (`--bg-canvas`)
- **Card / Surface:** `#141416` (`--bg-surface`)
- **Elevated / Active Pill:** `#1C1C1F` (`--bg-elevated`)
- **Subtle Hover:** `#18181B` (`--bg-hover`)
- **Hairline Border:** `rgba(255, 255, 255, 0.08)` (`--border-hairline`)
- **Strong Border:** `rgba(255, 255, 255, 0.14)` (`--border-strong`)
- **Primary Text:** `#FAFAFA` (`--text-primary`)
- **Secondary Text:** `#A1A1AA` (`--text-secondary`)
- **Muted Text:** `#71717A` (`--text-muted`)
- **Primary CTA:** `#FAFAFA` background with `#09090B` text (`--cta-bg`, `--cta-text`)

### Light Mode (Alabaster)
- **Sidebar / Rail:** `#F2F2F4` (`--bg-sidebar`)
- **Canvas:** `#F7F7F8` (`--bg-canvas`)
- **Card / Surface:** `#FFFFFF` (`--bg-surface`)
- **Elevated / Active Pill:** `#ECECEF` (`--bg-elevated`)
- **Subtle Hover:** `#F0F0F3` (`--bg-hover`)
- **Hairline Border:** `rgba(9, 9, 11, 0.08)` (`--border-hairline`)
- **Strong Border:** `rgba(9, 9, 11, 0.16)` (`--border-strong`)
- **Primary Text:** `#09090B` (`--text-primary`)
- **Secondary Text:** `#52525B` (`--text-secondary`)
- **Muted Text:** `#71717A` (`--text-muted`)
- **Primary CTA:** `#09090B` background with `#FAFAFA` text (`--cta-bg`, `--cta-text`)

### Semantic Data Accents (Telemetry & Status Only)
- **Nominal / Verified / Safe:** `#34D399` (Dark) / `#059669` (Light)
- **Telemetry / Violet:** `#A78BFA` (Dark) / `#7C3AED` (Light)
- **Warning / Needs Human / High:** `#FBBF24` (Dark) / `#D97706` (Light)
- **Critical / Blocked / Error:** `#F87171` (Dark) / `#DC2626` (Light)

## Typography
- **UI Sans:** `'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, sans-serif`
- **Monospace (IDs, timestamps, metrics, TOTP):** `'IBM Plex Mono', ui-monospace, monospace`
- **Tabular numerals:** `font-variant-numeric: tabular-nums` on all KPIs, counters, tables, and countdowns.

## Component Grammar
- **Grouped Sidebar:** Section labels (`OPERATIONS`, `GOVERNANCE`, `CLIENT`), pill active state (`--bg-elevated`), live numeric count badges, and bottom-left compact Guardrails/Tenants card.
- **Topbar:** Breadcrumb trail (`Operations / Triage Queue`), working inline search bar (`Search cases, tenants, IOCs...` -> `/queue?q=...`), theme toggle, MFA trigger, and user identity chip.
- **Underline Tabs:** Clean horizontal tab strip with 2px `#FAFAFA` (dark) / `#09090B` (light) active indicator.
- **Joined KPI Strip (`.kpi-strip`):** Seamless 3-4 column metric bar with 1px internal dividers, inline delta indicators, and subtle SVG sparkline waves.
- **Analytics Hero (`.analytics-hero`):** Split card pairing a headline count, `SegmentedBreakdown` horizontal bar + legend, and the rotating dot-matrix `ThreatGlobeWidget` with floating telemetry tags.
- **Tables & Lists:** Crisp 1px row dividers, `ClientAvatar` monogram badges, `StatusDot` indicators, and hover row highlights.

## Craftsmanship Rules
- Zero em dashes (`—`) in UI copy; use colons, commas, or middle dots (`·`).
- `cursor: pointer` on all interactive controls; `:focus-visible` 2px outline.
- Respect `prefers-reduced-motion: reduce` for globe rotation and transitions.
- Mobile responsive (`<= 900px`) with collapsible drawer sidebar and stacked KPI/hero grids.

## Web Design Inspiration & Reference Library
- `https://inspora.design` - Primary monochrome obsidian aesthetic & SaaS gallery
- `https://app.walbox.io` - Reference dashboard layout (grouped sidebar, joined sparkline KPIs, segmented breakdown + dot-matrix globe)
- `https://design.recordmee.com` - Premium 3D website prompts
- `https://recordmee.com` / `https://3d.site.recordmee.com` - Award-winning web & 3D motion references
- `https://skill.lounchpad.com` - UI component & skill patterns
- `https://recent.design` - Curated web design inspiration
- `https://fontinlogo.com` - Typography pairing references
