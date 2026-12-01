import { eq } from 'drizzle-orm';
import { getDb, schema } from '@3jn/backend/db';
import { route, json, ApiError } from '@3jn/backend/http';
import { requireRole } from '@3jn/backend/auth';
import { getStripe, isStripeConfigured } from '@3jn/backend/stripe';
import { appUrl } from '@3jn/backend/payments';

/** Starts (or resumes) Stripe Connect onboarding so founders receive raises and investors receive revenue-share payments. */
export const POST = route(async (req) => {
  const user = await requireRole('PROJECT_OWNER', 'INVESTOR');
  if (!isStripeConfigured()) throw new ApiError(503, 'Payouts are not available yet.', 'PAYMENTS_NOT_CONFIGURED');
  const stripe = getStripe();
  let accountId = user.stripeAccountId;
  if (!accountId) {
    const account = await stripe.accounts.create({ type: 'express', email: user.email, metadata: { userId: user.id } });
    accountId = account.id;
    await getDb().update(schema.users).set({ stripeAccountId: accountId, stripeConnectStatus: 'PENDING' }).where(eq(schema.users.id, user.id));
  }
  const base = appUrl(req);
  const link = await stripe.accountLinks.create({
    account: accountId,
    type: 'account_onboarding',
    refresh_url: `${base}/dashboard/account?tab=payouts&refresh=1`,
    return_url: `${base}/dashboard/account?tab=payouts&onboarding=done`,
  });
  return json({ accountId, url: link.url });
});
