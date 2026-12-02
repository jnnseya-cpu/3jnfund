import { eq } from 'drizzle-orm';
import Stripe from 'stripe';
import { getDb, schema } from '@3jn/backend/db';
import { route, json, ApiError } from '@3jn/backend/http';
import { requireRole } from '@3jn/backend/auth';
import { getStripe, isStripeConfigured } from '@3jn/backend/stripe';
import { appUrl } from '@3jn/backend/payments';

/**
 * Turns a Stripe error into a message a person can act on. The common ones come from the platform's
 * Stripe account not being set up for Connect yet, which only the platform owner can fix in Stripe.
 */
function explain(e: unknown): ApiError {
  const msg = e instanceof Error ? e.message : String(e);
  console.error('[stripe] connect onboarding failed:', msg);
  if (/signed up for Connect|Connect is not enabled|platform-profile|managing losses|responsibilities/i.test(msg)) {
    return new ApiError(
      503,
      'Payout accounts cannot be opened yet: Stripe Connect is not fully set up on the platform. The 3JN team has been told; please try again later.',
      'STRIPE_CONNECT_NOT_READY',
      { stripe: msg }
    );
  }
  if (e instanceof Stripe.errors.StripeError) {
    return new ApiError(502, `Stripe could not open your payout account: ${msg}`, 'STRIPE_ERROR');
  }
  return new ApiError(500, 'Something went wrong. Please try again.', 'INTERNAL');
}

/** Starts (or resumes) Stripe Connect onboarding so founders receive raises and investors receive revenue-share payments. */
export const POST = route(async (req) => {
  const user = await requireRole('PROJECT_OWNER', 'INVESTOR');
  if (!isStripeConfigured()) throw new ApiError(503, 'Payouts are not available yet.', 'PAYMENTS_NOT_CONFIGURED');
  const stripe = getStripe();
  const db = getDb();
  const base = appUrl(req);

  const newAccount = async () => {
    const account = await stripe.accounts.create({ type: 'express', email: user.email, metadata: { userId: user.id } });
    await db.update(schema.users).set({ stripeAccountId: account.id, stripeConnectStatus: 'PENDING' }).where(eq(schema.users.id, user.id));
    return account.id;
  };
  const linkFor = (account: string) =>
    stripe.accountLinks.create({
      account,
      type: 'account_onboarding',
      refresh_url: `${base}/dashboard/account?tab=payouts&refresh=1`,
      return_url: `${base}/dashboard/account?tab=payouts&onboarding=done`,
    });

  try {
    let accountId = user.stripeAccountId ?? (await newAccount());
    let link;
    try {
      link = await linkFor(accountId);
    } catch (e) {
      // An account saved earlier that this Stripe account cannot see (e.g. made in test mode): start again.
      if (e instanceof Stripe.errors.StripeError && (e.code === 'resource_missing' || /No such account/i.test(e.message))) {
        accountId = await newAccount();
        link = await linkFor(accountId);
      } else {
        throw e;
      }
    }
    return json({ accountId, url: link.url });
  } catch (e) {
    throw explain(e);
  }
});
