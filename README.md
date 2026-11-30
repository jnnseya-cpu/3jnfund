# 3JN Fund

Equity and share crowdfunding for every investor, from individuals to institutions. Built with Next.js 15, PostgreSQL and a multi-provider AI layer (Claude, ChatGPT and Gemini) that runs much of the day-to-day operation through AI agents.

## What's inside

- **Marketplace:** filterable equity, profit-share and hybrid deals with live market insights.
- **Accounts:** email and password sign-in, roles (investor, project owner, admin, super admin, compliance, support, accounting), httpOnly sessions.
- **Investing:** identity verification (KYC) gate, investment limits, Stripe Checkout and webhooks, Stripe Connect payouts for founders.
- **AI gateway** (`src/server/ai`): one interface over Anthropic, OpenAI and Google SDKs, with tool calling, structured output, automatic failover, and usage and cost logging.
- **AI agents** (`src/server/agents`):
  - KYC Compliance: reviews documents and selfies, then recommends or approves.
  - Listing Review: reviews submitted projects and sets a readiness score.
  - Launch Announcer: notifies investors when a project goes live.
  - Operations Monitor: sends a daily briefing to staff.
  - Support Concierge: chat for visitors and users, with read-only tools.

  Each agent can be set to Off, Recommend (a person approves) or Auto (acts within its safety rules) in **Dashboard › AI Control Centre**.

## Getting started

```bash
npm install
cp .env.example .env.local   # then fill in DATABASE_URL and any keys you have
npm run db:migrate
npm run create-admin -- --email you@company.com --name "Your Name"
npm run dev
```

Optional local sample data (never on a live site): `npm run db:seed`.

## Configuration

See `.env.example`. Without Stripe keys, payments show "not available yet". Without any AI key, AI features and agents are skipped with a clear message. Neither case ever charges anyone.

## Tests

```bash
npm run build && npm run test:api   # API + agent integration tests (needs Postgres)
npm run test:unit                   # AI gateway unit tests
npx vitest run                      # other unit tests
```
