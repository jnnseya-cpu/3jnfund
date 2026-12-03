import { route, json, rateLimit } from '@3jn/backend/http';
import { requireUser } from '@3jn/backend/auth';
import { isStripeConfigured } from '@3jn/backend/stripe';
import { reconcileStripeCheckouts } from '@3jn/backend/payments';

let last = 0;

/**
 * Opening the wallet checks Stripe for recent paid checkouts that were never applied (a missed
 * webhook) and applies them, so paid credits always arrive. At most once a minute for everyone.
 */
export const POST = route(async () => {
  const user = await requireUser();
  await rateLimit(`wallet-reconcile:${user.id}`, 10, 60 * 60_000);
  if (!isStripeConfigured() || Date.now() - last < 60_000) return json({ applied: 0, skipped: true });
  last = Date.now();
  const r = await reconcileStripeCheckouts(72);
  return json(r);
});
