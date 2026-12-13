# NightShift

Multi-tenant defensive AI Security Operations (SOC) platform built for Managed Service Providers (MSPs) serving mid-sized European companies.

## Key Capabilities (V1)

- **Multi-Client Isolation (PostgreSQL RLS):** Dedicated non-superuser role `nightshift_app` (`NOBYPASSRLS`) + `FORCE ROW LEVEL SECURITY` on all client-scoped tables, per-transaction `SET LOCAL`, Argon2id password hashing, Fernet-encrypted TOTP MFA + recovery codes, rotating refresh sessions with reuse detection, rate limiting, and append-only `audit_logs`.
- **OCSF v1.3.0 Ingestion & 3-Client Simulator:** Normalizes `sign_in`, `mfa_prompt`, `mailbox_rule`, `file_access`, and `endpoint_alert` telemetry and seeds 8 realistic scenarios across 3 fictional EU companies (`Mittelbau Werkzeugtechnik GmbH`, `Südwind Logistik GmbH`, `Klarblick MedTech GmbH`), including benign look-alikes and an adversarial prompt-injection scenario.
- **Deterministic Correlation & Case Desk:** Groups related events into prioritized cases sorted by severity, business impact, and NIS2 scope.
- **Read-Only AI Investigation Agent:** Runs inside `SET TRANSACTION READ ONLY` + single-client RLS (`msp_scope = 'single'`), cites verified `event_id`s for every claim, rejects unverified outputs (`needs_human`), and degrades gracefully when the LLM provider is unavailable. Includes zero-cost `MockLLMProvider` by default plus optional `OpenAICompatibleLLMProvider`.
- **Policy Engine & Simulated Actions:** Per-client, per-action policies (`forbidden`, `needs_approval`, `automatic` with protected VIP target downgrades). All V1 response actions (`end_sessions`, `block_signin`, `disable_mail_rule`, `isolate_device`) are **100% simulated**.
- **NIS2 & GDPR Draft Reports:** Tracks German BSIG/NIS2 deadlines (24h early warning, 72h notification, 1-month final report) and GDPR (72h) notes, generating German (`de`) and English (`en`) drafts labelled as drafts for human editing and manual export. Never auto-submits.
- **Client Portal & Accuracy Dashboard:** Plain-language client incident view, Managing Director monthly executive sign-off, and benchmark accuracy metrics across the simulator scenarios.

## One-Command Quick Start

### Prerequisites
- Docker Desktop (Docker Engine + Docker Compose v2).

### Start NightShift
```bash
docker compose up -d --build
```
On first boot, `api` runs Alembic migrations (`0001`–`0004`), seeds the 3 EU clients, 6 demo users, 8 simulator scenarios, and runs `MockLLMProvider` investigations across all 8 cases.

### Access URLs
- **Web Dashboard (Dark & Light Mode):** http://localhost:3000
- **API Swagger Docs:** http://localhost:8000/docs
- **Health Check:** http://localhost:3000/health (returns `db_user: "nightshift_app"`)

### Seeded Demo Accounts (Dev Only)
Shared password for all demo accounts: `NightShift-Demo-2026!`
- `admin@nightshift.example` (`msp_admin`, MFA TOTP secret: `JBSWY3DPEHPK3PXP`)
- `tech@nightshift.example` (`msp_technician`, MFA TOTP secret: `JBSWY3DPEHPK3PXQ`)
- `it-lead@mittelbau.example` (`client_it_lead`, Mittelbau Werkzeugtechnik GmbH)
- `md@mittelbau.example` (`client_md`, Mittelbau Werkzeugtechnik GmbH — can sign off monthly summary)
- `it-lead@suedwind.example` (`client_it_lead`, Südwind Logistik GmbH)
- `it-lead@klarblick.example` (`client_it_lead`, Klarblick MedTech GmbH)

## Running Tests & Linter
```bash
docker compose exec -T api pytest -v
docker compose exec -T api ruff check app tests
```

## Architecture & Known V1 Limits
- See [docs/SECURITY_REVIEW.md](docs/SECURITY_REVIEW.md) and [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).
- **V1 Limits:** All containment actions are simulated; rate limiting is in-memory per API process; Phase 8 (live read-only Microsoft 365 / Entra ID / Defender Graph connector) is deferred until explicitly requested.
