import { z } from 'zod';
import { CAMPAIGN_RULES, EQUITY_RULES, ROYALTY_RULES } from '@3jn/shared/deal-terms';
import { route, json, readJson } from '@3jn/backend/http';
import { requireRole } from '@3jn/backend/auth';
import { audit } from '@3jn/backend/audit';
import { integrationStatus, platformControls, setPlatformControls } from '@3jn/backend/platform';
import { INVESTOR_FEE_RATE, SUCCESS_FEE_RATE } from '@3jn/backend/projects';
import { providerFees, setProviderFees } from '@3jn/backend/payment-fees';

export const dynamic = 'force-dynamic';

/** What is set up, the fixed platform rules, and the switches staff can change. */
export const GET = route(async () => {
  await requireRole('ADMIN');
  return json({
    controls: await platformControls(),
    providerFees: await providerFees(),
    integrations: integrationStatus(),
    rules: [
      ['Founder success fee', `${SUCCESS_FEE_RATE * 100}% of the amount needed, added to the target, kept only on success`],
      ['Investor processing fee', `${INVESTOR_FEE_RATE * 100}% on top of each investment, refunded if the raise fails`],
      ['Card and mobile-money fees', 'paid by the payer on top, at the rates below; not refundable'],
      ['Founder keeps at least', `${EQUITY_RULES.founderMinPct}% of the company`],
      ['Investors together at most', `${EQUITY_RULES.investorPoolMaxPct}%`],
      ['One investor at most', `${EQUITY_RULES.singleInvestorMaxPct}% (a connected group ${EQUITY_RULES.groupMaxPct}%)`],
      ['Revenue share paid to investors', `at most ${ROYALTY_RULES.revenueShareMaxPct}% of revenue`],
      ['How long a raise stays open', `${CAMPAIGN_RULES.minDays} to ${CAMPAIGN_RULES.maxDays} days (1 to 3 months)`],
      ['AI credits', '100 credits = $1; packs of $10, $20 and $30, plus the provider fee'],
    ],
  });
});

const body = z.object({
  investmentsPaused: z.boolean(),
  pauseMessage: z.string().trim().max(300).default(''),
});

/** Pause or resume new investments (for maintenance or an incident). */
export const PUT = route(async (req) => {
  const admin = await requireRole('SUPER_ADMIN');
  const next = await readJson(req, body);
  await setPlatformControls(next, admin.id);
  await audit({ actorId: admin.id, action: next.investmentsPaused ? 'platform.investments_paused' : 'platform.investments_resumed', entityType: 'settings', entityId: 'platform', details: next });
  return json({ controls: next });
});

const rate = z.object({ pct: z.coerce.number().min(0).max(20), fixed: z.coerce.number().min(0).max(5) });
const feesBody = z.object({ card: rate, bitripay: rate, koda: rate });

/** Set the card and mobile-money provider rates that investors, founders and credit buyers pay on top. */
export const PATCH = route(async (req) => {
  const admin = await requireRole('SUPER_ADMIN', 'ACCOUNTING_OPERATOR');
  const next = await readJson(req, feesBody);
  await setProviderFees(next, admin.id);
  await audit({ actorId: admin.id, action: 'platform.provider_fees_changed', entityType: 'settings', entityId: 'payment_fees', details: next });
  return json({ providerFees: next });
});
