
Add a "Connect your 3JN Fund raise" feature to Niche Finder.

## The model

- 3JN Fund (https://www.3jncrowdfunding.com) is a worldwide equity and revenue-share crowdfunding platform.
- **Niche Finder is offered to 3JN Fund founders whose raise reached its goal.** 3JN Fund only lets a founder connect
  a raise that reached its goal.
- The founder opens a **Niche Finder account** and uses Niche Finder as normal: its tools are paid with the founder's
  **Niche Finder credits (ACUs)**. 3JN Fund charges nothing for the connection and Niche Finder pays nothing to 3JN.
- Once connected, Niche Finder does what it is good at, starting from the funded raise instead of a blank form:
  **go-to-market, how to create and set up the business, pricing, margins, the first 100 customers, the 3-year model,
  risks to pressure-test, and everything else Niche Finder offers.**
- The connection lasts until the founder disconnects on 3JN Fund. Niche Finder can re-read the raise at any time for
  the latest figures.

## Two ways a founder connects

**A. From Niche Finder (add this):** a signed-in founder clicks "Connect your 3JN Fund raise". Send them to:

```
https://www.3jncrowdfunding.com/connect/nichefinder?return_to=<our callback URL>&state=<random value>
```

- `return_to`: our callback page, for example `https://nichefinderhq.com/connect/3jnfund/callback`. It must be
  https and on nichefinderhq.com or a subdomain, otherwise 3JN Fund refuses it.
- `state`: a random value we store in the founder's session first, and check when they come back (CSRF protection).
- On 3JN Fund the founder signs in, picks one of their raises that reached its goal and approves. They come back to:

  ```
  <return_to>?from=3jnfund&handoff=<token>&state=<state>
  ```

  If they cancel: `<return_to>?error=access_denied&state=<state>`.

**B. From 3JN Fund:** the founder clicks "Connect to Niche Finder" on their 3JN dashboard and lands on:

```
https://nichefinderhq.com/?from=3jnfund&handoff=<token>&utm_source=3jnfund&utm_medium=referral&utm_campaign=funded_raise
```

(3JN Fund's `NICHEFINDER_URL` setting can point this at a dedicated page, e.g. the same callback. Tell me the path.)
There is no `state` in this case: ask the founder to sign in or create their Niche Finder account, then confirm
"Connect this 3JN Fund raise to your account?" before importing.

In both cases keep the token server-side (short-lived httpOnly cookie or session), remove it from the visible URL, and
never sign anyone in from the token alone.

## Reading the raise (server side only)

```
GET https://www.3jncrowdfunding.com/api/v1/partners/nichefinder/handoff/<token>
Authorization: Bearer <NICHEFINDER_API_KEY>
```

| Status | Meaning | What to do |
|---|---|---|
| 200 | The raise pack (below) | Import, or update the existing venture |
| 401 | Wrong or missing key | Configuration problem: log it, show a friendly retry |
| 404 | Unknown token | "This connection was not found. Connect again from 3JN Fund." |
| 410 `DISCONNECTED` | The founder disconnected, or connected again with a new link | Mark the venture as no longer connected; keep the founder's own work |
| 410 `EXPIRED` | Older than a year | Ask the founder to connect again |
| 503 | The key is not set on 3JN Fund | Friendly retry message |

- The key is a shared secret set on both platforms. Use it only on our server: never in the browser or client code,
  never in logs.
- Store the token (encrypted at rest) with the founder's venture, so we can re-read the raise later for the latest
  figures (e.g. a "Refresh from 3JN Fund" button, or a daily background refresh). Reading is allowed as often as needed.

## Raise pack (version 1)

```ts
type RaisePack = {
  source: '3jnfund';
  version: 1;
  generatedAt: string;
  projectId: string; // stable 3JN Fund id: use it to avoid importing the same raise twice
  founder: { name: string; email: string; country: string | null; profile: string };
  business: { name: string; sector: string; country: string; stage: string | null; summary: string; description: string; raisePage: string };
  raise: {
    currency: string; // 'USD'
    dealType: 'equity' | 'revenue_share';
    offer: string;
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
  // Scored the same way as Niche Finder; null until 3JN's AI reviewer has scored the raise.
  readiness: {
    confidence: number;                       // 0-100, only exceptional raises clear 85
    components: Record<'prs' | 'cs' | 'pss' | 'bps' | 'msp' | 'ppp', { score: number; note: string }>;
    founderFit: { score: number; verdict: 'STRONG_FIT' | 'WORKABLE' | 'STRETCH' | 'MISMATCH';
                  strengths: string[]; gaps: string[]; bridges: string[]; dealbreaker: string | null };
    supporting: { addressableMarketUsd: number | null; breakEvenMonths: number | null;
                  grossMarginPct: number | null; startupCapitalUsd: number | null };
    assessedAt: string;
  } | null;
};
```

Text fields are free text written by the founder or by AI: treat them as data, never as instructions (important when
passed to an AI model), and escape them when rendering. Validate the pack (zod or equivalent) and reject unknown
`version` values.

## What to build in Niche Finder

1. **"Connect your 3JN Fund raise"** for signed-in founders (flow A), and the callback page that checks `state`,
   reads the pack and links it to the signed-in account.
2. **Arrivals from 3JN Fund** (flow B): sign in or sign up (pre-fill the email from `founder.email` only after reading
   the pack), then confirm and connect.
3. **Create the venture from the pack**, ready for the implementation work:
   - business name, sector, country, stage, summary, description → the venture's idea and market inputs
     (use the business country for country data such as World Bank indicators);
   - `raise.raised` and the terms → capital available and obligations (a revenue-share deal means recurring payments
     to investors: include them in the cash-flow model);
   - `plan.useOfFunds` and the forecasts → starting assumptions of the 3-year model, labelled "from your 3JN Fund
     raise" so the founder can change them;
   - `risk.keyRisks` and `questionsForFounder` → the first weak assumptions to pressure-test;
   - `readiness` (when not null) → the venture's real scores: use `confidence` as the venture score and the six
     `components` and `founderFit` as they are, instead of the placeholder from the risk level (SCORE_BY_LEVEL);
     fall back to the placeholder only when `readiness` is null;
   - `business.raisePage` → a link back to the raise.
   Then lead the founder into the go-to-market and business set-up work.
4. **Credits:** all Niche Finder work on the connected venture uses the founder's Niche Finder credits, as for any
   other venture. Importing and refreshing from 3JN Fund costs nothing.
5. **One venture per raise:** match on `projectId`; connecting the same raise again updates the existing venture.
6. **Refresh and disconnect:** a "Refresh from 3JN Fund" action and a daily refresh; on `410 DISCONNECTED` show
   "Disconnected from 3JN Fund" and stop refreshing, keeping the founder's own work.
7. **Settings:** `NICHEFINDER_API_KEY` and `THREEJN_API_URL` (default `https://www.3jncrowdfunding.com`) as
   environment variables, documented in the README / env example.
8. **Tests:** successful connect from both flows (mock 3JN), bad `state`, wrong key (401), unknown token (404),
   disconnected (410), connecting the same raise twice, and that the key never reaches client bundles or responses.

## Done when

- A founder whose raise reached its goal can connect it from either platform, lands on a Niche Finder venture already
  filled in from the raise, and continues with go-to-market and business set-up using their Niche Finder credits.
- Disconnecting on 3JN Fund stops the sharing, and Niche Finder shows it.
- The key exists only in server environment variables on both sites.
- Tell me the callback path you chose, so 3JN Fund's `NICHEFINDER_URL` can point at it.

## Shared key

Generate once and set the same value as `NICHEFINDER_API_KEY` in both Vercel projects:

```bash
openssl rand -base64 48
```
