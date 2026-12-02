import type Stripe from 'stripe';
import { getStripe, isStripeConfigured } from '@3jn/backend/stripe';
import { confirmInvestment, cancelInvestment, confirmTopup } from '@3jn/backend/payments';
import { confirmRoyaltyFunding } from '@3jn/backend/royalty';
import { eq } from 'drizzle-orm';
import { getDb, schema } from '@3jn/backend/db';

export const dynamic = 'force-dynamic';

/** Stripe webhook: confirms investments and wallet top-ups. Signature is verified. */
export async function POST(req: Request) {
  // Two Stripe destinations can point here, each with its own signing secret:
  // "Your account" (checkout events) and "Connected accounts" (account.updated).
  const secrets = [process.env.STRIPE_WEBHOOK_SECRET, process.env.STRIPE_CONNECT_WEBHOOK_SECRET].filter((s): s is string => Boolean(s));
  if (!isStripeConfigured() || !secrets.length) return new Response('Stripe is not configured', { status: 503 });

  const signature = req.headers.get('stripe-signature');
  if (!signature) return new Response('Missing signature', { status: 400 });

  const raw = await req.text();
  let event: Stripe.Event | null = null;
  for (const secret of secrets) {
    try {
      event = getStripe().webhooks.constructEvent(raw, signature, secret);
      break;
    } catch {
      // Try the other destination's secret.
    }
  }
  if (!event) return new Response('Invalid signature', { status: 400 });

  try {
    if (event.type === 'checkout.session.completed') {
      const s = event.data.object as Stripe.Checkout.Session;
      if (s.payment_status === 'paid') {
        const ref = String(s.payment_intent ?? s.id);
        if (s.metadata?.kind === 'investment' && s.metadata.refId) {
          await confirmInvestment(s.metadata.refId, ref);
        } else if (s.metadata?.kind === 'royalty' && s.metadata.refId) {
          await confirmRoyaltyFunding(s.metadata.refId, ref);
        } else if (s.metadata?.kind === 'topup' && s.metadata.refId) {
          const [userId, acu] = s.metadata.refId.split(':');
          await confirmTopup(userId, Number(acu), ref);
        }
      }
    } else if (event.type === 'checkout.session.expired') {
      const s = event.data.object as Stripe.Checkout.Session;
      if (s.metadata?.kind === 'investment' && s.metadata.refId) await cancelInvestment(s.metadata.refId);
    } else if (event.type === 'account.updated') {
      const a = event.data.object as Stripe.Account;
      if (a.charges_enabled && a.payouts_enabled) {
        await getDb().update(schema.users).set({ stripeConnectStatus: 'COMPLETED' }).where(eq(schema.users.stripeAccountId, a.id));
      }
    }
  } catch (e) {
    console.error('[stripe webhook] handler failed', event.type, e);
    return new Response('Handler error', { status: 500 }); // Stripe will retry.
  }
  return new Response('ok');
}
