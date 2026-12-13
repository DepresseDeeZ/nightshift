# NightShift Design System

## Identity & Direction
- **Theme:** European Industrial SOC Watch-Desk.
- **Character:** Calm, high-contrast operational instrumentation designed for long overnight triage shifts and executive clarity. No decorative gradients, no neon glows, no generic AI marketing copy.

## Color Tokens (WCAG AA)
- **Dark Mode (Default):**
  - Canvas: `#0B0F14`
  - Surface: `#121821`
  - Surface Elevated: `#18212D`
  - Border: `#253244`
  - Text Primary: `#EDF2F7`
  - Text Muted: `#9BA8B8`
  - Accent: `#3B82F6` (Hover `#2563EB`)
- **Light Mode:**
  - Canvas: `#F4F6F9`
  - Surface: `#FFFFFF`
  - Surface Elevated: `#F8FAFC`
  - Border: `#CBD5E1`
  - Text Primary: `#0F172A`
  - Text Muted: `#475569`
  - Accent: `#1D4ED8` (Hover `#1E40AF`)
- **Semantic Status:**
  - Critical / Malicious: `#DC2626`
  - High / Warning: `#D97706`
  - Medium / Pending: `#0284C7`
  - Low / Harmless / Contained: `#059669`

## Typography
- **UI Sans:** `'Plus Jakarta Sans', 'Segoe UI', system-ui, -apple-system, sans-serif`
- **Tabular Monospace:** `'IBM Plex Mono', ui-monospace, SFMono-Regular, Menlo, monospace` (used strictly for case numbers, event UUIDs, IP addresses, timestamps, and statutory deadline countdowns).

## Craftsmanship Rules
- Both Dark and Light modes must be 100% functional and legible.
- Every interactive control has a visible `:focus-visible` indicator and `cursor: pointer` (or `not-allowed` when disabled).
- Zero dead buttons, zero em dashes (`—`) in UI copy, and real loading/empty/error states on every view.
- Responsive desktop sidebar and mobile drawer (`<= 900px`) with 44px minimum touch targets.
