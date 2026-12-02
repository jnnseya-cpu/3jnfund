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

## Option A: Vercel (one project, about 5 minutes)

On Vercel the website runs the backend inside itself, so there is a single project. Everything is configured in the root `vercel.json`; nothing needs changing on the import screen.

1. **Add New › Project**, import `3jnfund`, keep Root Directory `./`, click **Deploy**. The site goes live; until a database is connected, pages load but sign-up and data do not work.
2. **Storage › Create Database › Neon**, connect it to the project.
3. **Settings › Environment Variables:** fill in [`docs/vercel.env`](vercel.env) and paste it (see *Settings* below). This includes your admin login.
4. **Deployments › ⋯ › Redeploy.** The redeploy creates the database tables and your admin account. Sign in at `/login` with `ADMIN_EMAIL` and `ADMIN_PASSWORD`.

### Settings

All settings are in [`docs/vercel.env`](vercel.env), ready to fill in and paste into **Settings › Environment Variables**. Delete lines you leave empty. Redeploy after any change.

| Setting | What it does | Where to get it |
|---|---|---|
| `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_NAME` | Your super-admin login, created on the next deploy. Later deploys never overwrite a password you changed on the site. | You choose them (password: 8+ characters, a letter and a number) |
| `CRON_SECRET` | Protects the daily job that closes raises, pays founders and refunds investors | Any long random text |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `EMAIL_FROM` | Sends email from your own mail server: password resets, and every notification (raise funded, payment received, verification result…) | Your email provider's SMTP settings |
| `ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, `GEMINI_API_KEY` | AI tools and agents; any or all (the platform fails over between them) | console.anthropic.com, platform.openai.com, aistudio.google.com |
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` | Real payments and payouts | Stripe dashboard (see *Payments* below) |
| `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM`, `TWILIO_WHATSAPP_FROM` | Optional SMS and WhatsApp for important notices. Without them, those channels are only logged (sandbox). | console.twilio.com |
| `BITRIPAY_SECRET_KEY`, `BITRIPAY_WEBHOOK_SECRET` | Optional mobile money through BitriPay (Orange Money, M-Pesa, Airtel Money, Africell…), refunds included | BitriPay developer portal |
| `KODA_SECRET_KEY`, `KODA_WEBHOOK_SECRET` | Optional mobile money verified by KODA (payers pay your own mobile-money number; refunds are made by hand) | KODA › Developers |
| `PLAID_CLIENT_ID`, `PLAID_SECRET`, `PLAID_ENV` | Optional bank linking: users confirm they own a bank account; compliance sees the result. Off unless both keys are set. | dashboard.plaid.com › Developers › Keys (`sandbox` to test, `production` when approved by Plaid) |
| `PAYMENTS_SIMULATE=true` | Lets people try investing without being charged, until Stripe is set up | Remove before taking real money |
| `DATABASE_URL` | The database | Added automatically by the Neon connection |

### Email

1. Create a mailbox for sending, e.g. `no-reply@3jncrowdfunding.com`, at your email provider.
2. Fill in `SMTP_HOST`, `SMTP_PORT` (465 for SSL, 587 for STARTTLS), `SMTP_USER` (the mailbox) and `SMTP_PASSWORD` from your provider's SMTP settings. For Google Workspace or Microsoft 365, use an app password.
3. Emails come from `EMAIL_FROM`. Replies go to the right team automatically: **investors@** for investors, **founders@** for founders, **support@** for everyone else.
4. For good delivery (not spam), make sure your domain has the SPF, DKIM and DMARC records your email provider gives you.

**With Hostinger:** `SMTP_HOST=smtp.hostinger.com`, `SMTP_PORT=465`, `SMTP_USER` = the full mailbox address (e.g. `no-reply@3jncrowdfunding.com`), `SMTP_PASSWORD` = its password. Create that mailbox in hPanel › Emails first; `EMAIL_FROM` must use the same address. If the domain's DNS is not managed by Hostinger, copy the SPF, DKIM and DMARC records from hPanel › Emails › DNS settings to wherever the DNS is (for example, Vercel if the domain's nameservers point there).
5. **Contact addresses:** the site lists six addresses. Create them at your email provider (Google Workspace, Zoho, Microsoft 365…) as aliases of the main inbox, so everything arrives in one place:

   | Address | For |
   |---|---|
   | info@3jncrowdfunding.com | Main inbox |
   | investors@3jncrowdfunding.com | Investors |
   | founders@3jncrowdfunding.com | Founders |
   | support@3jncrowdfunding.com | Account and technical help |
   | compliance@3jncrowdfunding.com | Identity checks, complaints, regulation |
   | partners@3jncrowdfunding.com | Partners and press |

   To rename one, edit `CONTACTS` in `packages/shared/src/site.ts`.

### Communications

**Dashboard › Communications** (admins) shows every event the platform sends (34, in 10 categories), which channels each uses (in-app, email, SMS, WhatsApp, push), recent deliveries with their status, a preview of each branded email, and **Send test to me**. Channels without a provider record attempts as *sandbox*, so every flow can be tested first. Users choose their channels per topic under **Account › Notifications**; security, money and compliance notices marked mandatory are sent regardless, and WhatsApp is opt-in. Push notifications are logged only for now.

### Admin login

Set `ADMIN_EMAIL` and `ADMIN_PASSWORD`, redeploy, and sign in at `/login`. If someone had already signed up with that email, that account is taken over: it becomes the admin with your password and is signed out everywhere. Forgot the admin password? Use **Forgot your password?** on the sign-in page (needs email set up).

**Your domain:** **Settings › Domains**, add `3jncrowdfunding.com` and `www.3jncrowdfunding.com`, and add the DNS records Vercel shows (usually an A record `@` → `76.76.21.21` and a CNAME `www` → `cname.vercel-dns.com`; use exactly what Vercel displays). Vercel issues HTTPS automatically. The site address is already `https://3jncrowdfunding.com` in the code; to use another, set `NEXT_PUBLIC_BASE_URL` and redeploy.

**What is different on Vercel**
- **Uploads** are limited to about 4 MB each (a Vercel limit). The site says so before uploading; founders add videos as YouTube or Vimeo links.
- **The scheduled job** runs once a day (06:07 UTC), which works on every plan. On Pro, change `"7 6 * * *"` in the root `vercel.json` to `"7 * * * *"` for hourly.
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
2. **Developers › Webhooks › Add destination**, twice, both to `https://3jncrowdfunding.com/api/v1/stripe/webhook` with the **Snapshot** payload and the default API version:
   - **Your account**: events `checkout.session.completed` and `checkout.session.expired`. Copy its signing secret into `STRIPE_WEBHOOK_SECRET`.
   - **Connected accounts**: event `account.updated` (tells the platform when a founder's payout account is ready). Copy its signing secret into `STRIPE_CONNECT_WEBHOOK_SECRET`.
3. **Settings › Payments › Adaptive Pricing:** turn it on so investors can pay by card in their own currency. Amounts are still recorded in US dollars.
4. Founders receive payouts through Stripe Connect: enable Connect in the Stripe dashboard.

Use test keys first. Once Stripe keys are set, `PAYMENTS_SIMULATE` is ignored.

## Mobile money (BitriPay and KODA)

Optional, and each is on only when its secret key is set. Investors then choose **card** or **mobile money** when they invest, top up AI credits or (founders) pay revenue share. Amounts stay in US dollars.

- **BitriPay** is a payment gateway. Create a key in the developer portal, then a webhook endpoint for `https://3jncrowdfunding.com/api/v1/payments/bitripay/webhook` and put its `whsec_` secret in `BITRIPAY_WEBHOOK_SECRET`. If a raise fails, BitriPay payments are refunded automatically.
- **KODA** verifies payments that investors send to **your own** mobile-money number; it never holds money. Create a key under Developers and set the webhook to `https://3jncrowdfunding.com/api/v1/payments/koda/webhook`. If a raise fails, KODA payments must be refunded by a person: **Admin › Payouts** lists them, and staff get an alert; enter the refund's transaction reference there and the investor is told.
- A webhook only says *which* payment changed: the platform always asks BitriPay or KODA for the payment's real status before confirming anything, and the scheduled job catches up on any webhook that never arrived.
- Test first with test keys and the providers' sandbox numbers (BitriPay: +243000000501 succeeds; KODA: reference TEST-OK-25000).

## After going live

- **Sample data:** never run `npm run db:seed` on a live site.
- **Exchange rates** refresh hourly from open.er-api.com. Staff can also set them with `PUT /api/v1/admin/fx`.
- **Backups:** Render backs up paid databases daily. On your own server, back up the `db-data` volume (for example a nightly `pg_dump`).
- **Updates:** push to the deployed branch. Vercel and Render redeploy automatically; with Docker, run `git pull && docker compose up -d --build`. Database migrations run on every deployment.
