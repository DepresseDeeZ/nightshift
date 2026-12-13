# Free Hosting Guide: Netlify + Render + Neon ($0/month)

NightShift runs its React frontend on **Netlify Free** (`https://nightshift.umangraval.me`), its FastAPI backend on **Render Free** (Docker), and its PostgreSQL database with Row-Level Security (RLS) on **Neon Free**.

---

## 1. Create the Free PostgreSQL Database (Neon)

1. Sign in at `https://neon.tech` and create a free project named `nightshift` (or link an existing project via `neon init` + `neon deploy`, which writes `.env.local`).
2. Bootstrap the non-superuser `nightshift_app` role (`NOBYPASSRLS`) and generate `.env.neon` (git-ignored) with separated `DATABASE_OWNER_URL` and `DATABASE_URL`:

```powershell
docker compose build api
docker run --rm --env-file .env.local -v "${PWD}:/work" nightshift-api `
  python -m app.db.bootstrap_neon_rls --write-env /work/.env.neon
```

3. To run the local Docker stack (`api`, `worker`, `web`) directly against Neon with strict RLS enforcement:

```powershell
docker compose stop postgres
docker compose -f docker-compose.yml -f docker-compose.neon.yml --env-file .env.neon up -d --force-recreate api worker web
```

4. `.env.neon` also holds the exact `DATABASE_OWNER_URL` (`neondb_owner`, unpooled) and `DATABASE_URL` (`nightshift_app`, pooled) values to paste into Render Free below.

---

## 2. Deploy the FastAPI Backend on Render Free

1. Sign in at `https://render.com` with GitHub.
2. Click **New -> Blueprint** and select `DepresseDeeZ/nightshift`.
3. Render reads [render.yaml](../render.yaml) and creates `nightshift-api` on the **Free** plan.
4. Paste your two values from `.env.neon` into:
   - `DATABASE_OWNER_URL`
   - `DATABASE_URL`
5. Click **Apply** and wait for `/health` to return `{"status":"ok","database":"ok","db_user":"nightshift_app"}`.
6. Copy your Render service URL (for example `https://nightshift-api.onrender.com`).

---

## 3. Connect Netlify Frontend (`VITE_API_BASE_URL`)

1. Open your NightShift project in Netlify -> **Project configuration -> Environment variables**.
2. Add:
   - Key: `VITE_API_BASE_URL`
   - Value: `https://nightshift-api.onrender.com` (your Render URL, no trailing slash)
3. Trigger a new deploy in Netlify (**Deploys -> Trigger deploy -> Clear cache and deploy site**).

---

## 4. Attach `nightshift.umangraval.me` in Netlify

Because `umangraval.me` is already managed on Netlify DNS:

1. Open your NightShift project in Netlify -> **Domain management -> Add a domain**.
2. Enter `nightshift.umangraval.me` and confirm.
3. Netlify automatically creates the DNS record and provisions a free Let's Encrypt SSL certificate.
