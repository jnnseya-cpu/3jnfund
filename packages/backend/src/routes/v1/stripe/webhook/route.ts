import type Stripe from 'stripe';
import { getStripe, isStripeConfigured } from '@3jn/backend/stripe';
import { cancelInvestment, applyStripeCheckout } from '@3jn/backend/payments';
import { eq } from 'drizzle-orm';
import { getDb, schema } from '@3jn/backend/db';
import { audit } from '@3jn/backend/audit';
import { emitToStaff, L } from '@3jn/backend/comms';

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

  // Payments are only ever taken on the platform's own account: a checkout event from a connected account is ignored.
  if (event.account && !event.type.startsWith('account.')) return new Response('ok');

  try {
    if (event.type === 'charge.dispute.created' || event.type === 'charge.refunded') {
      await moneyTakenBack(event);
    } else if (event.type === 'checkout.session.completed' || event.type === 'checkout.session.async_payment_succeeded') {
      await applyStripeCheckout(event.data.object as Stripe.Checkout.Session as never);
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

/**
 * A chargeback, or a refund made outside the platform (in the Stripe dashboard): the investment no longer has the
 * money behind it. It is logged and staff are told straight away, so the holding can be reviewed before any payout
 * or royalty is paid on it.
 */
async function moneyTakenBack(event: Stripe.Event) {
  const obj = event.data.object as Stripe.Dispute | Stripe.Charge;
  const pi = typeof obj.payment_intent === 'string' ? obj.payment_intent : obj.payment_intent?.id;
  if (!pi) return;
  const intent = await getStripe().paymentIntents.retrieve(pi);
  const { kind, refId } = intent.metadata ?? {};
  if (kind !== 'investment' || !refId) return;
  const [inv] = await getDb().select().from(schema.investments).where(eq(schema.investments.id, refId));
  // Refunds the platform made itself have already set the investment to REFUNDED.
  if (!inv || inv.status !== 'PAID') return;
  const dispute = event.type === 'charge.dispute.created';
  await audit({ actorId: inv.investorId, action: dispute ? 'investment.disputed' : 'investment.refunded_outside', entityType: 'investment', entityId: inv.id, details: { paymentIntent: pi, amount: inv.amount, projectId: inv.projectId } });
  await emitToStaff(
    'payments.chargeback',
    L(dispute ? 'A card payment was disputed' : 'A payment was refunded outside the platform', dispute ? 'Un paiement par carte est contesté' : 'Un paiement a été remboursé hors de la plateforme', {
      es: dispute ? 'Se ha disputado un pago con tarjeta' : 'Se reembolsó un pago fuera de la plataforma',
      pt: dispute ? 'Um pagamento com cartão foi contestado' : 'Um pagamento foi reembolsado fora da plataforma',
      sw: dispute ? 'Malipo ya kadi yamepingwa' : 'Malipo yamerejeshwa nje ya jukwaa',
      ar: dispute ? 'تم الاعتراض على دفعة بالبطاقة' : 'تم استرداد دفعة خارج المنصة',
    }),
    L(
      `Investment ${inv.id} (${inv.amount.toLocaleString('en-US')}) no longer has its money behind it. Review it before any payout or royalty is paid on it.`,
      `L’investissement ${inv.id} (${inv.amount.toLocaleString('fr-FR')}) n’est plus couvert par son paiement. Vérifiez-le avant tout versement ou toute redevance.`
    ),
    '/dashboard/admin/investments',
    ['ADMIN', 'SUPER_ADMIN', 'ACCOUNTING_OPERATOR']
  );
}
