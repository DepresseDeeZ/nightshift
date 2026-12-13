# Napkin Runbook

## Curation Rules
- Re-prioritize on every read.
- Keep recurring, high-value notes only.
- Max 10 items per category.
- Each item includes date + "Do instead".

## Execution & Validation (Highest Priority)
1. **[2026-12-13] PostgreSQL RLS requires non-superuser role**
   Do instead: Run migrations as table owner, and execute all application queries as `nightshift_app` (`NOBYPASSRLS`) with `FORCE ROW LEVEL SECURITY` and per-transaction `SET LOCAL`.
2. **[2026-12-13] Explicit UUID casts in `SECURITY DEFINER` SQL calls & `.example` emails**
   Do instead: Use `CAST(:param AS uuid)` when passing UUID strings to PostgreSQL `SECURITY DEFINER` functions, and use `.example` (never `.test` or `.local`) in test/seed emails so `email-validator` accepts them.
3. **[2026-12-13] Commit ingestion before opening read-only AI tool session**
   Do instead: Ensure `db.commit()` completes after `run_simulator()` / ingestion before calling `investigate_case()`, because `read_only_client_session` opens an isolated transaction that only sees committed events.

## Shell & Command Reliability
1. **[2026-12-13] Windows PowerShell 5.1 syntax & CLI paths**
   Do instead: Use `;` instead of `&&` or `||`, and invoke `gh` via `& "C:\Program Files\GitHub CLI\gh.exe"` and `docker` via `"C:\Program Files\Docker\Docker\resources\bin\docker.exe"` when not on `PATH`.

## Domain Behavior Guardrails
1. **[2026-12-13] AI agents must remain strictly read-only and single-tenant**
   Do instead: Bind AI tool queries to `app.msp_scope = 'single'` and route all response actions through the deterministic rule-based policy engine.

## User Directives
1. **[2026-12-13] Phased build with explicit approval gates**
   Do instead: Build one phase at a time, run tests, show how to start, state what is unfinished, then stop and wait for user OK.
2. **[2026-12-13] Curated web design reference library & readable security UI**
   Do instead: Consult the saved reference list in `DESIGN.md` (`design.recordmee.com`, `recordmee.com`, `3d.site.recordmee.com`, `skill.lounchpad.com`, `recent.design`, `inspora.design`, `fontinlogo.com`) and prioritize plain-English clarity, purposeful `<hr>` dividers, subtle 3D/scroll/rotation widgets, and `prefers-reduced-motion` support.
