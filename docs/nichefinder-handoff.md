# 3JN Fund → Niche Finder hand-off

After a raise succeeds on 3JN Fund, the founder is recommended to continue on Niche Finder
(https://nichefinderhq.com), which turns the funded plan into action. The founder can carry the
raise over in one click. This page describes what 3JN Fund sends and what Niche Finder needs to
add to receive it.

## What the founder sees on 3JN Fund

- A notification and email when the raise succeeds ("Turn your raise into results").
- On the founder dashboard, on every successful raise: **Continue on Niche Finder** and
  **Download your raise pack** (the same data as a JSON file).

## How the hand-off works

1. The founder clicks **Continue on Niche Finder**. 3JN Fund creates a one-time link, valid for
   30 days, and opens:

   ```
   https://nichefinderhq.com/?from=3jnfund&handoff=<token>&utm_source=3jnfund&utm_medium=referral&utm_campaign=funded_raise
   ```

   (`NICHEFINDER_URL` on 3JN Fund changes the address, for example to a dedicated import page.)

2. Niche Finder's **server** fetches the raise with the token and the shared key:

   ```
   GET https://www.3jncrowdfunding.com/api/v1/partners/nichefinder/handoff/<token>
   Authorization: Bearer <NICHEFINDER_API_KEY>
   ```

   - `200`: the raise pack (below).
   - `401`: missing or wrong key. `404`: unknown token. `410`: the link expired (the founder can
     make a new one). `503`: the key is not set on 3JN Fund yet.
   - The key must never reach the browser: call this from Niche Finder's server only.

3. Niche Finder signs the founder in (or up), matching on `founder.email`, and creates their
   venture from the pack.

## Setting it up

Generate one long random secret and set it as `NICHEFINDER_API_KEY` in **both** projects' Vercel
environment variables. 3JN Fund's admin **Platform settings** page shows whether it is set.

## The raise pack (version 1)

```json
{
  "source": "3jnfund",
  "version": 1,
  "generatedAt": "2026-12-02T18:00:00.000Z",
  "founder": { "name": "…", "email": "…", "country": "…", "profile": "…" },
  "business": { "name": "…", "sector": "…", "country": "…", "stage": "…", "summary": "…", "description": "…", "raisePage": "https://www.3jncrowdfunding.com/projects/…" },
  "raise": {
    "currency": "USD", "dealType": "equity | revenue_share", "offer": "…",
    "amountRequested": 40000, "target": 42000, "raised": 42000, "investors": 37, "closedAt": "…",
    "equityOffered": 10, "revenueShare": null
  },
  "plan": {
    "useOfFunds": "…", "revenueForecast": "…", "expenseForecast": "…", "profitForecast": "…",
    "cashFlowForecast": "…", "breakEven": "…", "investorReturns": "…",
    "pitch": { "headline": "…", "short": "…", "full": "…", "faq": "…", "riskNote": "…" }
  },
  "risk": { "level": "MODERATE", "score": 48, "summary": "…", "keyRisks": [], "questionsForFounder": [] }
}
```

The founder is told, before they click, that their business details, plan, forecasts, terms,
results and risk assessment, with their name and email, are shared with Niche Finder.
