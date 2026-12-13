# NightShift Design System (Pitch-Black shadcn/ui + 21st.dev)

## R-31 Design Decisions (One-Line Reasons)
- **Color (Pitch-Black `#09090B` + `#111113` cards):** Overnight SOC analysts work in low-light rooms, so a true matte pitch-black surface reduces glare while keeping 1px `#232329` borders crisp without glows or gradients.
- **Light Mode (`#F7F7F8` + `#FFFFFF` cards):** Executive and daytime client portal users need a high-contrast light option that passes WCAG AA across every component.
- **Typography (`Plus Jakarta Sans` + `IBM Plex Mono`):** Geometric sans keeps dense triage tables legible, while monospace with `tabular-nums` aligns timestamps, IP addresses, case IDs, and SLA countdowns.
- **Layout (Collapsible 21st.dev Sidebar + Single-Purpose Screens):** Operations screens lead with the table or action queue the analyst acts on first, and metric strips show real counts only without decorative sparklines or globes.
- **Components (shadcn/ui + 21st.dev Collapsible Sidebar & Interactive Logs Table):** Standard Radix primitives provide Escape-to-close dialogs, keyboard-navigable tabs, and expandable OCSF/audit log rows without custom widget bloat.

## Color Tokens (WCAG AA Verified)
### Dark Mode (Default)
- Background / Sidebar: `#09090B`
- Card / Surface: `#111113`
- Muted / Hover Surface: `#18181B`
- Hairline Border: `#232329`
- Primary Text / Primary CTA: `#FAFAFA` (19.06:1 on `#09090B`)
- Secondary Text: `#A1A1AA` (7.36:1 on `#111113`)
- Muted Text: `#8E8E98` (5.81:1 on `#111113`)

### Light Mode
- Background / Sidebar: `#F7F7F8` / `#F2F2F4`
- Card / Surface: `#FFFFFF`
- Muted / Hover Surface: `#ECECEF`
- Hairline Border: `#E4E4E7`
- Primary Text / Primary CTA: `#09090B`
- Secondary Text: `#52525B` (7.73:1 on `#FFFFFF`)
- Muted Text: `#63636E` (5.54:1 on `#F7F7F8`)

### Semantic Severity & Status Accents (Status Only)
- Critical / Error: `#F87171` (Dark) / `#DC2626` (Light)
- High / Warning (Darkmatter Amber): `#E78A53` (Dark) / `#C2410C` (Light)
- Nominal / Contained: `#34D399` (Dark) / `#059669` (Light)

## Copywriting & Craftsmanship
- Plain, direct operational English (humanizer + antislop-copywriting).
- Zero em dashes (`—`), zero invented deltas or sparklines, zero decorative pulses or glows.
- Every data view handles loading, cause-plus-action empty, and error-plus-retry states.
- Mobile (`< lg`) uses a labeled `Menu` drawer trigger (`44px` tap targets), Escape to close, and responsive card/table reflow.
