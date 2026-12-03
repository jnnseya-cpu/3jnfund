import { z } from 'zod';
import { route, json, readJson, rateLimit, ApiError } from '@3jn/backend/http';
import { requireUser } from '@3jn/backend/auth';
import { getStripe, isStripeConfigured } from '@3jn/backend/stripe';
import { applyStripeCheckout } from '@3jn/backend/payments';

const body = z.object({ sessionId: z.string().regex(/^cs_[A-Za-z0-9_]+$/, 'Unknown payment.') });

/**
 * Called when someone returns from Stripe: asks Stripe whether the checkout was paid and, if so,
 * applies it straight away (credits, investment, royalty), without waiting for the webhook.
 */
export const POST = route(async (req) => {
  const user = await requireUser();
  await rateLimit(`stripe-confirm:${user.id}`, 30, 60 * 60_000);
  if (!isStripeConfigured()) throw new ApiError(503, 'Card payments are not set up.', 'STRIPE_NOT_CONFIGURED');
  const { sessionId } = await readJson(req, body);
  let s;
  try {
    s = await getStripe().checkout.sessions.retrieve(sessionId);
  } catch {
    throw new ApiError(404, 'Unknown payment.', 'NOT_FOUND');
  }
  // A top-up is only shown to the person it belongs to.
  if (s.metadata?.kind === 'topup' && !s.metadata.refId?.startsWith(`${user.id}:`)) throw new ApiError(404, 'Unknown payment.', 'NOT_FOUND');
  const result = await applyStripeCheckout(s as never);
  return json({ status: result === 'applied' ? 'SUCCEEDED' : s.status === 'expired' ? 'FAILED' : 'PENDING', kind: s.metadata?.kind ?? null });
});
