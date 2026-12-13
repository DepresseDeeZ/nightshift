# NightShift

Multi-tenant defensive AI Security Operations (SOC) platform built for Managed Service Providers (MSPs) serving mid-sized European businesses.

## Overview

- **Multi-tenant isolation:** Strict client separation enforced in PostgreSQL via Row-Level Security (RLS) using a dedicated non-superuser role (`nightshift_app`) and `FORCE ROW LEVEL SECURITY`.
- **OCSF-aligned ingestion (Phase 2):** Unified security event schema for sign-ins, mailbox rules, MFA prompts, file access, and endpoint alerts.
- **Evidence-linked AI investigation (Phase 4):** Read-only investigation agents that cite verifiable event IDs for every claim, with strict schema validation and prompt-injection resistance.
- **Rule-based response policy (Phase 5):** Deterministic per-client policies (`forbidden`, `needs_approval`, `automatic`) governing simulated response actions in V1.
- **NIS2 & GDPR draft reporting (Phase 6):** Deadline countdowns (24h early warning, 72h notification, 1-month final report, 72h GDPR breach note) with German and English drafts for human review and export.

## Phase 1 Quick Start (Backend Core, RLS, Auth & MFA)

### Prerequisites
- Docker Desktop running (Docker Engine + Docker Compose v2).

### Start the Stack
```powershell
docker compose up -d --build
```
On startup, the `api` container runs `alembic upgrade head` (as `nightshift_owner`), seeds demo data (when `SEED_DEMO_DATA=true`), and starts FastAPI on `http://localhost:8000` using the non-superuser `nightshift_app` role.

### Verify Health & API Docs
- Health check: `http://localhost:8000/health` (returns `status: ok`, `database: ok`, `db_user: nightshift_app`)
- Interactive Swagger UI: `http://localhost:8000/docs`

### Seeded Demo Accounts (Dev Only)
All seeded accounts share the dev password: `NightShift-Demo-2026!`
- `admin@nightshift.example` (`msp_admin`, MFA enabled — TOTP secret: `JBSWY3DPEHPK3PXP`)
- `tech@nightshift.example` (`msp_technician`, MFA enabled — TOTP secret: `JBSWY3DPEHPK3PXQ`)
- `it-lead@mittelbau.example` (`client_it_lead`, Mittelbau Werkzeugtechnik GmbH)
- `md@mittelbau.example` (`client_md`, Mittelbau Werkzeugtechnik GmbH)
- `it-lead@suedwind.example` (`client_it_lead`, Südwind Logistik GmbH)
- `it-lead@klarblick.example` (`client_it_lead`, Klarblick MedTech GmbH)

### Run Tests & Linter
```powershell
docker compose exec -T api pytest -v
docker compose exec -T api ruff check app tests
```

## Status & Unfinished Phases

- **Completed:** Phase 1 (Docker/PostgreSQL 16 RLS, Argon2id + TOTP MFA + recovery codes, refresh rotation & reuse detection, RBAC, append-only audit logs, 3-client demo seed, and security/API test suite).
- **Unfinished:**
  - Phase 2: OCSF-aligned ingestion API & 3-client scenario simulator.
  - Phase 3: Deterministic correlation engine, case queue, and case detail UI.
  - Phase 4: Read-only AI investigation agent, evidence verification, and prompt-injection tests.
  - Phase 5: Policy engine enforcement, approval workflow, simulated response actions, and audit log UI.
  - Phase 6: German/English NIS2 & GDPR draft reports and client portal with monthly sign-off.
  - Phase 7: Accuracy dashboard, security review, and deployment guide.
  - Phase 8 (on explicit request): Read-only Microsoft 365 / Entra ID / Defender connector via Microsoft Graph.
