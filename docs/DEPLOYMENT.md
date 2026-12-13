# NightShift V1 Deployment & Operations Guide

## Local / Single-Host Docker Compose

1. Copy `.env.example` to `.env` and set strong random values for `JWT_SECRET_KEY`, `MFA_ENCRYPTION_KEY`, `POSTGRES_OWNER_PASSWORD`, and `POSTGRES_APP_PASSWORD`.
2. For production (`APP_ENV=production`), set `SEED_DEMO_DATA=false` (the API refuses to start in production with dev secrets or demo seeding enabled).
3. Start services:
   ```bash
   docker compose up -d --build
   ```
4. Verify:
   - API health: `GET /health` -> `{"status": "ok", "database": "ok", "db_user": "nightshift_app"}`
   - Frontend UI: `http://localhost:3000`
   - API Swagger docs: `http://localhost:8000/docs`

## Future Scale Seams

- **Event Store (`app/interfaces/event_store.py`):** Swap `PostgresEventStore` for a ClickHouse implementation for high-volume event retention without changing correlation or AI agent logic.
- **Job Queue (`app/interfaces/job_dispatcher.py`):** Swap `PostgresJobDispatcher` (`SKIP LOCKED`) for Temporal workflows when multi-day SLA timers or distributed retries are needed.
- **LLM Provider (`app/interfaces/llm_provider.py`):** Keep `LLM_PROVIDER=mock` for zero-cost offline demos, or configure `LLM_PROVIDER=openai_compatible` with an EU-hosted endpoint and `LLM_API_KEY`.
