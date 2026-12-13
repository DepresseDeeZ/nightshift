# Project Memory — NightShift

## Tech Stack (V1)

- **Backend:** Python 3.12 (in Docker), FastAPI, Pydantic v2, SQLAlchemy / psycopg.
- **Database:** PostgreSQL 16 with Row-Level Security (RLS).
- **Background Jobs:** PostgreSQL `SKIP LOCKED` job queue behind a `JobDispatcher` interface (Temporal-ready seam).
- **Event Store:** PostgreSQL indexed OCSF-aligned columns + JSONB behind an `EventStore` interface (ClickHouse-ready seam).
- **Frontend:** React + TypeScript + Vite + Tailwind CSS (dark & light mode).
- **AI:** Provider-neutral `LLMProvider` interface + deterministic `MockLLMProvider` for zero-API-key tests and demos.
- **Local Runtime:** Docker Compose (`api`, `worker`, `web`, `postgres`).

## Roles

- `msp_admin`: Manages clients, staff, and policies.
- `msp_technician`: Works the cross-client incident queue, triggers/reviews investigations, approves or rejects actions, drafts reports.
- `client_it_lead`: Views only their own company's incidents and reports.
- `client_md`: Views plain-language monthly executive summary for their own company and signs off.

## Phases

1. Project setup, database, login/MFA, roles, client separation, tests.
2. Ingestion, common OCSF schema, 3-client simulator.
3. Correlation, cases, queue & case detail screens.
4. AI investigation agent with evidence links + prompt-injection tests.
5. Policy engine, approvals, simulated actions, audit log.
6. NIS2 and GDPR report drafts, client portal.
7. Accuracy dashboard, security review, deployment guide.
8. (On explicit request) Read-only Microsoft 365 / Entra ID / Defender connector via Microsoft Graph.
