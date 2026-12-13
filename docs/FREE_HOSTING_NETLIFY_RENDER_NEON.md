# Free Hosting Guide: Netlify + Render + Neon ($0/month)

NightShift runs its React frontend on **Netlify Free** (`https://nightshift.umangraval.me`), its FastAPI backend on **Render Free** (Docker), and its PostgreSQL database with Row-Level Security (RLS) on **Neon Free**.

---

## 1. Create the Free PostgreSQL Database (Neon)

1. Sign in at `https://neon.tech` and create a free project named `nightshift`.
2. Copy the default owner connection string (looks like `postgresql://neondb_owner:...@.../neondb?sslmode=require`) and convert the driver prefix to `postgresql+psycopg://` for `DATABASE_OWNER_URL`.
3. Open the **Neon SQL Editor** and run these statements to create the non-superuser `nightshift_app` role (`NOBYPASSRLS`) so PostgreSQL Row-Level Security is enforced:

```sql
CREATE ROLE nightshift_app LOGIN PASSWORD 'REPLACE_WITH_STRONG_PASSWORD' NOBYPASSRLS;
GRANT CONNECT ON DATABASE neondb TO nightshift_app;
GRANT USAGE ON SCHEMA public TO nightshift_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO nightshift_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO nightshift_app;
```

4. Build `DATABASE_URL` by replacing the user and password in your Neon string with `nightshift_app:REPLACE_WITH_STRONG_PASSWORD` (keeping `postgresql+psycopg://` and `?sslmode=require`).

---

## 2. Deploy the FastAPI Backend on Render Free

1. Sign in at `https://render.com` with GitHub.
2. Click **New -> Blueprint** and select `DepresseDeeZ/nightshift`.
3. Render reads [render.yaml](../render.yaml) and creates `nightshift-api` on the **Free** plan.
4. Paste your two Neon strings into:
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
