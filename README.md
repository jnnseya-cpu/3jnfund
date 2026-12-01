# 3JN Fund

Equity-share and royalty / revenue-share crowdfunding for everyone, from individuals to institutions. Built with Next.js 15, PostgreSQL and a multi-provider AI layer (Claude, ChatGPT and Gemini) that runs much of the day-to-day operation through AI agents.

## Repository layout

```
apps/web            @3jn/web      Frontend service (Next.js): pages, components, hooks. No backend code;
                                   it calls the backend over HTTP and forwards /api/* to it.
packages/backend    @3jn/backend  Backend service (standalone Node HTTP server, port 4000): database
                                   (Drizzle + PostgreSQL), auth, payments (Stripe), AI gateway and agents,
                                   funding lifecycle, royalty engine, API handlers (src/routes),
                                   migrations (drizzle/) and scripts (migrate, seed, create-admin).
packages/shared     @3jn/shared   Rules and types used by both sides: deal terms and concentration limits,
                                   exact royalty maths, money formatting, AI result shapes.
tests/                            unit/ (backend + shared), api/ (end-to-end against both running services
                                   and a real database), plus repository checks.
```

The frontend and backend are **two separate services** that share only `@3jn/shared`. Lint rules (`.eslintrc.js`) enforce it: shared code cannot import the backend, web, React or Next; the backend cannot import the web app; the web app cannot import the backend at all. See [docs/SYSTEM_ARCHITECTURE.md](docs/SYSTEM_ARCHITECTURE.md).

## What's inside

- **Two kinds of offer**, shown as two marketplace tabs:
  - *Equity share*: investors buy shares. The founder keeps at least 51%, investors together at most 49%, one person at most 2.5%.
  - *Royalty / revenue share*: investors receive a share of net collected revenue (or adjusted profit) each period until they reach an agreed ceiling or the term ends. One person can hold at most 2.5/49 of the payout pool.
- **One currency, every user's own view:** every target, investment, fee, payout and royalty is in US dollars. Each user picks a preferred currency (suggested from their country) and sees an approximate local equivalent next to USD figures; with Stripe Adaptive Pricing switched on, cards can be charged in that currency while the platform records USD.
- **Fees:** investors pay 2% on top (refunded if a raise fails); founders pay 5% of the amount they need, added to the target, only on success.
- **Funding lifecycle:** raises close automatically, founders are paid, failed raises are refunded in full.
- **Royalty engine:** periods, founder reports with evidence, independent review (AI auditor or staff), exact pence allocation with ceilings and carry-forward, investor payouts, overdue handling.
- **AI agents** (Dashboard › AI Control Centre): KYC Compliance, Listing Review, Risk Assessor, Launch Announcer, Royalty Auditor, Operations Monitor, Support Concierge. Each can be Off, Recommend or Auto.

## Getting started

```bash
npm install                      # installs all three packages (npm workspaces)
cp .env.example .env.local       # one file at the repository root; fill in DATABASE_URL and any keys
npm run db:migrate
npm run create-admin -- --email you@company.com --name "Your Name"
npm run dev                      # backend on :4000 and web on http://localhost:3000, together
```

Optional local sample data (never on a live site): `npm run db:seed`. Demo accounts use the password printed by the seed.

## Commands

| Command | What it does |
|---|---|
| `npm run dev` / `build` / `start` | Run (watch mode), build or serve both services together |
| `npm run dev:backend` / `build:backend` / `start:backend` | The backend service alone (`PORT`, default 4000) |
| `npm run dev:web` / `build:web` / `start:web` | The web service alone (`BACKEND_URL`, default http://localhost:4000) |
| `npm run typecheck` | Type-checks shared, backend, web and tests separately |
| `npm run lint` | Lints all three packages, including the boundary rules |
| `npm test` | Frontend and repository tests |
| `npm run test:unit` | Backend and shared unit tests |
| `npm run test:api:combined` | The same tests against the website alone, running the backend inside it (as on Vercel) |
| `npm run test:api` | End-to-end tests against both services (needs PostgreSQL and a prior `npm run build:web`; builds the backend itself) |
| `npm run db:generate` / `db:migrate` / `db:seed` | Database migrations and sample data |

## Deploying

Ready-made set-ups for [Vercel](apps/web/vercel.json) (one project; the website runs the backend inside itself), [Render](render.yaml) (one-click Blueprint, two services) and [Docker](docker-compose.yml) (any server, or `docker compose up` locally). Step by step: [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

## Configuration

See `.env.example`. Without Stripe keys, payments show "not available yet"; `PAYMENTS_SIMULATE=true` confirms payments instantly for local development. Without any AI key, AI features and agents are skipped with a clear message. Exchange rates (for local equivalents only) come from `FX_RATES_URL` (default open.er-api.com, refreshed by the scheduled job), or `FX_RATES_FILE`, or staff via `PUT /api/v1/admin/fx`; without a rate, no equivalent is shown. To let investors pay by card in their own currency, turn on Adaptive Pricing in the Stripe dashboard (Settings › Payments). `BACKEND_URL` tells the web service where the backend is; the backend listens on `PORT` (default 4000). Set `CRON_SECRET` and call `/api/v1/agents/cron` on a schedule to run raise closing, payouts, refunds and royalty servicing.
