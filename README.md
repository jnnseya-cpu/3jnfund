# 3JN Fund

Equity-share and royalty / revenue-share crowdfunding for everyone, from individuals to institutions. Built with Next.js 15, PostgreSQL and a multi-provider AI layer (Claude, ChatGPT and Gemini) that runs much of the day-to-day operation through AI agents.

## Repository layout

```
apps/web            @3jn/web      Next.js frontend: pages, components, hooks.
                                   src/app/api/** are routing files only; each forwards to a backend handler.
packages/backend    @3jn/backend  Server: database (Drizzle + PostgreSQL), auth, payments (Stripe),
                                   AI gateway and agents, funding lifecycle, royalty engine, API handlers
                                   (src/routes), migrations (drizzle/) and scripts (migrate, seed, create-admin).
packages/shared     @3jn/shared   Rules and types used by both sides: deal terms and concentration limits,
                                   exact royalty maths, money formatting, AI result shapes.
tests/                            unit/ (backend + shared), api/ (end-to-end against a real server and database),
                                   plus repository checks.
```

The boundaries are enforced by lint rules (`.eslintrc.js`): shared code cannot import the backend, web, React or Next; the backend cannot import the web app; and only `apps/web/src/app/api` routing files may import backend API handlers. Backend modules import `server-only`, so they can never end up in a browser bundle. See [docs/SYSTEM_ARCHITECTURE.md](docs/SYSTEM_ARCHITECTURE.md).

## What's inside

- **Two kinds of offer**, shown as two marketplace tabs:
  - *Equity share*: investors buy shares. The founder keeps at least 51%, investors together at most 49%, one person at most 2.5%.
  - *Royalty / revenue share*: investors receive a share of net collected revenue (or adjusted profit) each period until they reach an agreed ceiling or the term ends. One person can hold at most 2.5/49 of the payout pool.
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
npm run dev                      # http://localhost:3000
```

Optional local sample data (never on a live site): `npm run db:seed`. Demo accounts use the password printed by the seed.

## Commands

| Command | What it does |
|---|---|
| `npm run dev` / `build` / `start` | Run, build or serve the web app (which includes the backend handlers) |
| `npm run typecheck` | Type-checks shared, backend, web and tests separately |
| `npm run lint` | Lints all three packages, including the boundary rules |
| `npm test` | Frontend and repository tests |
| `npm run test:unit` | Backend and shared unit tests |
| `npm run test:api` | End-to-end API tests (needs PostgreSQL and a prior `npm run build`) |
| `npm run db:generate` / `db:migrate` / `db:seed` | Database migrations and sample data |

## Configuration

See `.env.example`. Without Stripe keys, payments show "not available yet"; `PAYMENTS_SIMULATE=true` confirms payments instantly for local development. Without any AI key, AI features and agents are skipped with a clear message. Set `CRON_SECRET` and call `/api/v1/agents/cron` on a schedule to run raise closing, payouts, refunds and royalty servicing.
