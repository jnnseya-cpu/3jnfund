# System architecture

3JN Fund is one TypeScript monorepo (npm workspaces) with three packages and one PostgreSQL database.

```
            browser
               │  HTTPS (pages + JSON API under /api/v1)
               ▼
  ┌──────────────────────────── apps/web (@3jn/web) ────────────────────────────┐
  │ Next.js App Router                                                          │
  │  pages, components, hooks  ──fetch──▶  src/app/api/**/route.ts (routing)    │
  │  server components (e.g. project page, sitemap) call backend services      │
  └───────────────────────────────────────┬─────────────────────────────────────┘
                                          │ imports
                                          ▼
  ┌──────────────────────── packages/backend (@3jn/backend) ────────────────────┐
  │ routes/       API handlers (auth, projects, investments, royalty, admin…)    │
  │ auth, http    sessions, roles, rate limits, error format                     │
  │ db/           Drizzle schema; drizzle/ holds the SQL migrations              │
  │ payments, lifecycle, royalty   money: Stripe, raise closing, payouts,        │
  │                                 refunds, royalty periods and remittances     │
  │ ai/, agents/  provider-neutral AI gateway; AI agents and their triggers      │
  │ scripts/      migrate, seed (development only), create-admin                 │
  └───────────────────────────────────────┬─────────────────────────────────────┘
                                          │ imports
                                          ▼
  ┌───────────────────────── packages/shared (@3jn/shared) ─────────────────────┐
  │ deal-terms     offer types, 51/49/2.5% rules, investor limits                │
  │ royalty-math   exact BigInt allocation, ceilings, carry-forward, periods     │
  │ format, types, project-options, ai-contracts, marketplace                    │
  └─────────────────────────────────────────────────────────────────────────────┘
```

The web app also imports `@3jn/shared` directly, so the browser shows exactly the numbers the server enforces (for example the invest panel's stake and maximum investment).

## Rules

| Package | May import | Must not import |
|---|---|---|
| shared | zod | backend, web, React, Next, `server-only` |
| backend | shared, server libraries | web (`@/…`) |
| web | shared; backend from server code only; backend API handlers only in `src/app/api` | backend from `'use client'` files (blocked at build time by `server-only`) |

Enforced by `.eslintrc.js` (`no-restricted-imports`) and `server-only`.

## Deployment shape

The backend is compiled into the web app's server (`experimental.externalDir`), so one Next.js deployment serves pages and the API. Because the API lives in its own package with its own handlers, it can later be served by a standalone Node server without touching the frontend.

Runtime needs: PostgreSQL, `DATABASE_URL`, a scheduler calling `/api/v1/agents/cron` with `CRON_SECRET`, Stripe keys for real payments, and at least one AI provider key for the agents. Configuration is read from the environment, or locally from the repository root `.env.local`.

## Money flows

- Investor pays investment + 2% processing fee. Only the investment counts towards the raise.
- Founder's 5% success fee is added to the target (request × 1.05) and kept only on success.
- Raise closes automatically: success pays the founder (Stripe Connect), failure refunds investors in full.
- Royalty contracts: each period's approved basis × pool rate is shared by credited amount ÷ full target, capped at each investor's ceiling; the founder funds it and investors are paid individually. All amounts are integer pence.
