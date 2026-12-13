# Architecture Decision Records (ADRs)

## ADR-001: Multi-Tenant Isolation via PostgreSQL RLS
- **Decision:** Enforce client isolation in PostgreSQL using `FORCE ROW LEVEL SECURITY` on all client-scoped tables and a dedicated non-superuser role (`nightshift_app`, `NOBYPASSRLS`) for all application queries.
- **Mechanism:** Each request/worker transaction sets `SET LOCAL app.current_client_id`, `app.current_role`, and `app.msp_scope` (`single` or `all`). AI agent tools always force `app.msp_scope = 'single'` and bind `app.current_client_id` to the target case's client.
- **Rationale:** Defense-in-depth at the database layer prevents accidental cross-tenant leaks even if an application query misses a `WHERE` clause.

## ADR-002: Background Jobs via PostgreSQL `SKIP LOCKED`
- **Decision:** Implement V1 background jobs using a PostgreSQL `jobs` table polled with `SELECT ... FOR UPDATE SKIP LOCKED` behind a `JobDispatcher` interface.
- **Rationale:** Zero extra broker infrastructure in V1 while preserving a clean seam to swap in Temporal later.

## ADR-003: `EventStore` Repository Seam for ClickHouse
- **Decision:** Wrap all event writes and queries behind an `EventStore` interface, backed by PostgreSQL in V1.
- **Rationale:** Enables migrating high-volume event storage to ClickHouse later without rewriting correlation or AI investigation logic.

## ADR-004: Authentication & MFA
- **Decision:** Use Argon2id password hashing, TOTP MFA (`pyotp`) with encrypted secrets and hashed recovery codes, short-lived JWT access tokens, and DB-backed revocable refresh sessions.
- **Rationale:** Satisfies V1 security requirements with standard, auditable primitives.

## ADR-005: Provider-Neutral `LLMProvider` + `MockLLMProvider`
- **Decision:** Define a provider-neutral `LLMProvider` interface with a deterministic `MockLLMProvider` enabled by default when no external API key is configured.
- **Rationale:** Guarantees tests, CI, and local demos run reliably without external API keys or network dependencies.
