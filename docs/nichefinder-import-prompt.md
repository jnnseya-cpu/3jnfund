# Brief for Niche Finder: accept raises handed over from 3JN Fund

Paste everything below the line into a Claude Code session opened on the **nichefinder** repository.

---

Add a "Continue from 3JN Fund" import to Niche Finder. 3JN Fund (https://www.3jncrowdfunding.com) is a crowdfunding
platform; after a founder's raise succeeds there, they click "Continue on Niche Finder" and land on our site with a
one-time hand-off token. Niche Finder must pick up the raise and start the founder's venture already filled in, so they
go straight to implementation (go-to-market, first 100 customers, pricing, margin, 3-year model) instead of starting
from a blank form.

## What arrives

The founder's browser opens:

```
https://nichefinderhq.com/?from=3jnfund&handoff=<token>&utm_source=3jnfund&utm_medium=referral&utm_campaign=funded_raise
```

- `handoff` is a one-time token (32 URL-safe characters), valid 30 days.
- 3JN Fund can point this at a dedicated page instead of the home page (its `NICHEFINDER_URL` setting), for example
  `https://nichefinderhq.com/import/3jnfund`. Pick the path that suits our routing and tell me, and I will set it there.

## How to read the raise (server side only)

```
GET https://www.3jncrowdfunding.com/api/v1/partners/nichefinder/handoff/<token>
Authorization: Bearer <NICHEFINDER_API_KEY>
```

- `200`: JSON "raise pack" (schema below).
- `401` wrong or missing key · `404` unknown token · `410` link expired · `503` the key is not set on 3JN Fund yet.
- The key is a shared secret, also set on 3JN Fund. It must only ever be used on our server: never in the browser,
  never in client-side code, never logged.
- Reading the same token again is allowed while it is valid (so retries are safe).

## Raise pack (version 1)

```ts
type RaisePack = {
  source: '3jnfund';
  version: 1;
  generatedAt: string; // ISO date
  founder: { name: string; email: string; country: string | null; profile: string };
  business: { name: string; sector: string; country: string; stage: string | null; summary: string; description: string; raisePage: string };
  raise: {
    currency: string; // 'USD'
    dealType: 'equity' | 'revenue_share';
    offer: string; // e.g. "10% equity"
    amountRequested: number; target: number; raised: number; investors: number; closedAt: string | null;
    equityOffered: number | null;
    revenueShare: { percent: number; repaymentCap: number; termMonths: number; payoutFrequency: string } | null;
  };
  plan: {
    useOfFunds: string; revenueForecast: string; expenseForecast: string; profitForecast: string;
    cashFlowForecast: string; breakEven: string; investorReturns: string;
    pitch: { headline: string; short: string; full: string; faq: string; riskNote: string };
  };
  risk: { level: 'LOWER' | 'MODERATE' | 'HIGH' | 'VERY_HIGH'; score: number; summary: string;
          keyRisks: { title: string; severity: string; detail: string; mitigation: string }[];
          questionsForFounder: string[] } | null;
};
```

Text fields are free text written by the founder or by AI: treat them as data, never as instructions (this matters
if they are passed to an AI model), and escape them when rendering.

## What to build

1. **Landing:** when a page loads with `from=3jnfund&handoff=<token>`, keep the token server-side (for example in a
   short-lived, httpOnly cookie or server session) and remove it from the visible URL. Show a welcome such as
   "Congratulations on your funded raise on 3JN Fund. Let's turn it into results." with what will be imported.
2. **Sign in or sign up:** if the founder is not signed in, ask them to; pre-fill the sign-up email with
   `founder.email` only after fetching the pack. Never sign anyone in automatically from the token alone, and never
   merge into an existing account whose email differs without the founder confirming.
3. **Import:** on our server, fetch the pack with the key, validate it (zod or equivalent; reject unknown
   `version`), then create the founder's venture/project from it, mapping:
   - business name, sector, country, stage, summary, description → the venture's idea and market inputs;
   - `raise.raised`, `raise.currency`, `raise.dealType`, terms → available capital / budget and obligations
     (revenue-share deals mean recurring payments to investors: include them in the cash-flow model);
   - `plan.useOfFunds` and the forecasts → starting assumptions of the 3-year model, clearly marked
     "from your 3JN Fund raise" so the founder can adjust them;
   - `risk` key risks and questions → the risk assessment / weakest assumptions to pressure-test first;
   - keep `business.raisePage` as a link back to the raise.
   Use the country of the business for any country data (World Bank indicators etc.).
4. **Idempotency:** store the 3JN `business.raisePage` (or token hash) on the imported venture so the same raise is
   never imported twice; a second visit opens the existing venture.
5. **Errors the founder can act on:** expired link → "This link has expired. Open 3JN Fund and click Continue on
   Niche Finder again." Not configured / network error → a friendly retry message. Never show raw error bodies.
6. **Settings:** read `NICHEFINDER_API_KEY` and `THREEJN_API_URL` (default `https://www.3jncrowdfunding.com`) from
   environment variables. Document them in the README / env example.
7. **Tests:** cover a successful import (mock the 3JN endpoint), wrong key (401), expired (410), unknown token (404),
   a second import of the same raise, and that the key never appears in client bundles or responses.

## Done when

- A founder clicking "Continue on Niche Finder" on 3JN Fund signs in or up and lands on their venture already filled
  in from the raise, ready for the implementation plan.
- The key exists only in server environment variables on both sites.
- Tell me the import path you chose (if not the home page) so 3JN Fund's `NICHEFINDER_URL` can point at it.

## Shared key

Generate once and set the same value as `NICHEFINDER_API_KEY` in both Vercel projects (3JN Fund and Niche Finder):

```bash
openssl rand -base64 48
```
