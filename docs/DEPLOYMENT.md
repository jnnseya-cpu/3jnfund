# Deploying 3JN Fund

The live site is **https://3jncrowdfunding.com** (www.3jncrowdfunding.com redirects there).

The platform is a website, a backend, a database and a scheduled job. On Render and Docker the website and backend run as two services; on Vercel the website runs the backend inside itself:

| Part | What it is | Public? |
|---|---|---|
| **web** (`apps/web`) | The website. Forwards every `/api/*` request to the backend. | Yes: this is the site address |
| **backend** (`packages/backend`) | The API: accounts, payments, AI, raises, royalties. | No: only the website and the scheduler talk to it |
| **database** | PostgreSQL 16. Uploaded files are stored in it too, so no disk is needed. | No |
| **scheduler** | Calls the backend once an hour: closes raises, pays founders, refunds failed raises, runs royalty periods, refreshes exchange rates. | No |

Three ready-made set-ups are included. Pick one.

---

## Option A: Vercel (one project, about 10 minutes)

On Vercel the website runs the backend inside itself, so there is a single project. The code is the same; only where it runs differs. Everything is configured in `apps/web/vercel.json`.

1. Sign in at [vercel.com](https://vercel.com) with GitHub.
2. **Add New › Project**, import the `3jnfund` repository.
3. On the configuration screen:
   - **Root Directory:** click **Edit** and choose `apps/web`. This is the only setting to change; the framework (Next.js) and the build commands come from `vercel.json`.
   - **Environment Variables:** add

     | Name | Value |
     |---|---|
     | `CRON_SECRET` | any long random text (protects the daily job) |
     | `ANTHROPIC_API_KEY` (and/or `OPENAI_API_KEY`, `GEMINI_API_KEY`) | your AI key, for the AI tools and agents |
     | `PAYMENTS_SIMULATE` | `true` only while trying it out without Stripe; remove for real payments |

     Do **not** add `BACKEND_URL` on Vercel.
4. Click **Deploy**. The first deployment stops with *"No database is connected"*: that is expected.
5. Open the project › **Storage › Create Database › Neon (Postgres)** › create it and **connect it to this project** (all environments). This adds `DATABASE_URL` automatically.
6. **Deployments ›** the latest one **› ⋯ › Redeploy.** The build now creates the database tables and the site goes live at `https://<project>.vercel.app`.
7. Create your admin account from your computer, using the database address from **Storage › your database › .env.local** (`DATABASE_URL`):
   ```bash
   DATABASE_URL="<paste it here>" npm run create-admin -- --email you@example.com --name "Your Name"
   ```
   (Run `npm install` in a copy of the repository first.) The password is printed once.

**Your domain:** **Settings › Domains**, add `3jncrowdfunding.com` and `www.3jncrowdfunding.com`, and add the DNS records Vercel shows (usually an A record `@` → `76.76.21.21` and a CNAME `www` → `cname.vercel-dns.com`; use exactly what Vercel displays). Vercel issues HTTPS automatically. The site address is already `https://3jncrowdfunding.com` in the code; to use another, set `NEXT_PUBLIC_BASE_URL` and redeploy.

**What is different on Vercel**
- **Uploads** are limited to about 4 MB each (a Vercel limit). The site says so before uploading; founders add videos as YouTube or Vimeo links.
- **The scheduled job** runs once a day (06:07 UTC), the most Vercel's Hobby plan allows. On a Pro plan, change `"7 6 * * *"` in `apps/web/vercel.json` to `"7 * * * *"` for hourly.
- **Long AI steps** can run up to 5 minutes per request on Hobby. If research steps time out, the Pro plan allows up to 13 minutes: raise `maxDuration` in `apps/web/src/app/api/[...path]/route.ts` to `800`.

---

## Option B: Render (two separate services, about 15 minutes)

`render.yaml` creates all four parts from this repository.

1. Sign in at [render.com](https://render.com) and connect your GitHub account.
2. **New › Blueprint**, choose the `3jnfund` repository and the branch to deploy.
3. Render asks for these values:

   | Setting | Where | What to enter |
   |---|---|---|
   | `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` | jnfund-backend | Leave empty for now. Investing then shows "not available yet". |
   | `ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, `GEMINI_API_KEY` | jnfund-backend | At least one, for the AI tools and agents. Others can stay empty. |

4. **Apply.** The first build takes a few minutes. The backend applies the database migrations every time it starts.
5. Create your admin account: open **jnfund-backend › Shell** and run
   ```bash
   npm run create-admin -- --email you@example.com --name "Your Name"
   ```
   The password is printed once. Sign in at the site address.

**Cost:** the Blueprint uses Render's smallest paid plans (Starter services, Basic 256 MB database, Starter cron job). Check Render's pricing page for current prices; plans can be changed per service in `render.yaml` or the dashboard.

### Connecting 3jncrowdfunding.com
The Blueprint already adds 3jncrowdfunding.com and www.3jncrowdfunding.com to the website service, and sets the site address to `https://3jncrowdfunding.com`.

1. In Render, open **jnfund-web › Settings › Custom Domains**. It lists the DNS records for each domain.
2. At the company where you bought the domain (its DNS settings), add exactly those records. They are usually:

   | Type | Name | Value |
   |---|---|---|
   | A | `@` (3jncrowdfunding.com) | the IP address Render shows (currently `216.24.57.1`) |
   | CNAME | `www` | `jnfund-web.onrender.com` |

   Remove any other A, AAAA or CNAME records for `@` and `www` (for example an old parking page). If the DNS provider supports ALIAS/ANAME records, Render may suggest one for `@` instead; use what Render shows.
3. Back in Render, select **Verify**. Render then issues the HTTPS certificate automatically. DNS changes can take from a few minutes to a few hours.
4. If you use Cloudflare for DNS, set both records to "DNS only" (grey cloud) until the certificate is issued.

Until the domain is connected, the site is reachable at `https://jnfund-web.onrender.com`. Sign-in works there too, but payment return links already point to 3jncrowdfunding.com.

To use a different address later, change `NEXT_PUBLIC_BASE_URL` on both jnfund-web and jnfund-backend and redeploy jnfund-web (the address is built into the pages).

---

## Option C: Docker (any server, Railway, Fly.io, or your own computer)

The `Dockerfile` builds two images (`--target backend`, `--target web`). `docker-compose.yml` runs everything on one machine.

### Try it on your computer
```bash
docker compose up --build
```
Open http://localhost:3000. Create your admin account:
```bash
docker compose exec backend npm run create-admin -- --email you@example.com --name "Your Name"
```
This local set-up confirms payments without charging (`PAYMENTS_SIMULATE`) and allows sign-in over plain `http://` (`INSECURE_COOKIES`). Keys can go in a `.env` file next to `docker-compose.yml` (copy `.env.example`); never commit it.

### On a server
1. Put HTTPS in front of port 3000 (for example [Caddy](https://caddyserver.com): `3jncrowdfunding.com { reverse_proxy localhost:3000 }`), and point the domain's A record at the server.
2. Create a `.env` file:
   ```bash
   SITE_URL=https://3jncrowdfunding.com
   POSTGRES_PASSWORD=<a long random password>
   CRON_SECRET=<a long random string>
   PAYMENTS_SIMULATE=false
   INSECURE_COOKIES=false
   STRIPE_SECRET_KEY=...
   STRIPE_WEBHOOK_SECRET=...
   ANTHROPIC_API_KEY=...
   ```
3. `docker compose up -d --build`

### On another platform
Deploy the two images as separate services and set:
- **backend:** `DATABASE_URL`, `CRON_SECRET`, `NEXT_PUBLIC_BASE_URL`, `TRUST_PROXY=true`, plus Stripe and AI keys. Add `DATABASE_SSL=true` if the database requires SSL. Listens on `PORT` (default 4000); health check `GET /healthz`.
- **web:** `BACKEND_URL` (the backend's private address, e.g. `http://backend:4000`; a bare `host:port` also works). Build with `--build-arg NEXT_PUBLIC_BASE_URL=https://3jncrowdfunding.com`.
- **scheduler:** run `node scripts/run-scheduler.mjs` hourly with `BACKEND_URL` and `CRON_SECRET`.

---

## Payments (Stripe)

1. In the Stripe dashboard, copy the secret key into `STRIPE_SECRET_KEY` (on Vercel: the project's environment variables; on Render: jnfund-backend). Redeploy after changing environment variables.
2. **Developers › Webhooks › Add endpoint:** `https://3jncrowdfunding.com/api/v1/stripe/webhook`. Copy its signing secret into `STRIPE_WEBHOOK_SECRET`.
3. **Settings › Payments › Adaptive Pricing:** turn it on so investors can pay by card in their own currency. Amounts are still recorded in US dollars.
4. Founders receive payouts through Stripe Connect: enable Connect in the Stripe dashboard.

Use test keys first. Once Stripe keys are set, `PAYMENTS_SIMULATE` is ignored.

## After going live

- **Sample data:** never run `npm run db:seed` on a live site.
- **Exchange rates** refresh hourly from open.er-api.com. Staff can also set them with `PUT /api/v1/admin/fx`.
- **Backups:** Render backs up paid databases daily. On your own server, back up the `db-data` volume (for example a nightly `pg_dump`).
- **Updates:** push to the deployed branch. Vercel and Render redeploy automatically; with Docker, run `git pull && docker compose up -d --build`. Database migrations run on every deployment.
