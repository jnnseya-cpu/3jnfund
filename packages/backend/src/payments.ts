import { siteUrl } from '@3jn/shared/site';
import 'server-only';
import { and, eq, sql } from 'drizzle-orm';
import { getDb, schema } from './db';
import { getStripe, isStripeConfigured } from '@3jn/backend/stripe';
import { ApiError } from './http';
import { adjustAcu } from './wallet';
import { audit } from './audit';
import { emit } from './comms';

export type PaymentMode = 'stripe' | 'simulated';

/**
 * Stripe when configured. `PAYMENTS_SIMULATE=true` confirms payments instantly
 * for local development and tests; it is ignored whenever Stripe keys exist.
 */
export function paymentMode(): PaymentMode {
  if (isStripeConfigured()) return 'stripe';
  if (process.env.PAYMENTS_SIMULATE === 'true') return 'simulated';
  throw new ApiError(503, 'Payments are not available yet. Please try again later.', 'PAYMENTS_NOT_CONFIGURED');
}

export function appUrl(req: Request) {
  // The backend sits behind the website, so its own request address is not the site's.
  return process.env.NEXT_PUBLIC_BASE_URL ? siteUrl() : new URL(req.url).origin;
}

export async function createCheckout(opts: {
  req: Request;
  kind: 'investment' | 'topup' | 'royalty';
  refId: string;
  userEmail: string;
  currency: string;
  lines: { name: string; amount: number }[];
  successPath: string;
  cancelPath: string;
}) {
  const base = appUrl(opts.req);
  const session = await getStripe().checkout.sessions.create({
    mode: 'payment',
    customer_email: opts.userEmail,
    line_items: opts.lines
      .filter((l) => l.amount > 0)
      .map((l) => ({
        quantity: 1,
        price_data: { currency: opts.currency.toLowerCase(), unit_amount: Math.round(l.amount * 100), product_data: { name: l.name } },
      })),
    // Amounts are always USD. With Adaptive Pricing switched on in the Stripe
    // dashboard (Settings > Payments > Adaptive Pricing), card holders see and
    // pay in their own currency where Stripe supports it; Stripe converts, and
    // the platform still receives, records and refunds USD.
    metadata: { kind: opts.kind, refId: opts.refId },
    payment_intent_data: { metadata: { kind: opts.kind, refId: opts.refId } },
    success_url: `${base}${opts.successPath}`,
    cancel_url: `${base}${opts.cancelPath}`,
  });
  return session;
}

/** Marks an investment paid and updates the project totals. Safe to call more than once. */
export async function confirmInvestment(investmentId: string, paymentReference: string) {
  const db = getDb();
  const result = await db.transaction(async (tx) => {
    const [inv] = await tx.select().from(schema.investments).where(eq(schema.investments.id, investmentId)).for('update');
    if (!inv) throw new ApiError(404, 'Investment not found.');
    if (inv.status === 'PAID') return null; // Already processed.

    await tx
      .update(schema.investments)
      .set({ status: 'PAID', paymentReference, updatedAt: new Date() })
      .where(eq(schema.investments.id, inv.id));

    const [{ priorPaid }] = await tx
      .select({ priorPaid: sql<number>`count(*)::int` })
      .from(schema.investments)
      .where(
        and(
          eq(schema.investments.projectId, inv.projectId),
          eq(schema.investments.investorId, inv.investorId),
          eq(schema.investments.status, 'PAID'),
          sql`${schema.investments.id} <> ${inv.id}`
        )
      );

    const [project] = await tx
      .update(schema.projects)
      .set({
        raisedAmount: sql`${schema.projects.raisedAmount} + ${inv.amount}`,
        investorCount: sql`${schema.projects.investorCount} + ${priorPaid === 0 ? 1 : 0}`,
        updatedAt: new Date(),
      })
      .where(eq(schema.projects.id, inv.projectId))
      .returning();

    if (project.status === 'LIVE' && project.raisedAmount >= project.fundingTarget && project.fundingTarget > 0) {
      await tx.update(schema.projects).set({ status: 'FUNDED' }).where(eq(schema.projects.id, project.id));
    }
    return { inv, project };
  });

  if (result) {
    const { inv, project } = result;
    await emit('investment.confirmed', inv.investorId, 'Investment confirmed', `Your investment in ${project.title} is confirmed.`, '/dashboard/portfolio');
    await emit('raise.investment_received', project.ownerId, 'New investment received', `${project.title} received a new investment.`, '/dashboard');
    await audit({ actorId: inv.investorId, action: 'investment.paid', entityType: 'investment', entityId: inv.id, details: { amount: inv.amount, projectId: project.id, paymentReference } });
  }
  return result;
}

export async function cancelInvestment(investmentId: string) {
  await getDb()
    .update(schema.investments)
    .set({ status: 'CANCELLED', updatedAt: new Date() })
    .where(and(eq(schema.investments.id, investmentId), eq(schema.investments.status, 'PAYMENT_PENDING')));
}

/** Credits a wallet top-up once per payment reference. */
export async function confirmTopup(userId: string, acu: number, paymentReference: string) {
  const db = getDb();
  return db.transaction(async (tx) => {
    // Serialise on the user row, then check for an existing credit with this reference.
    await tx.select({ id: schema.users.id }).from(schema.users).where(eq(schema.users.id, userId)).for('update');
    const existing = await tx
      .select({ id: schema.walletLedger.id })
      .from(schema.walletLedger)
      .where(and(eq(schema.walletLedger.userId, userId), eq(schema.walletLedger.reference, paymentReference)))
      .limit(1);
    if (existing.length) return null;
    return adjustAcu({ userId, amount: acu, type: 'PAYMENT_CREDIT', note: `Top-up of ${acu} credits`, reference: paymentReference }, tx);
  });
}

if (process.env.PAYMENTS_SIMULATE === 'true' && !isStripeConfigured()) {
  console.warn('[payments] PAYMENTS_SIMULATE is on: payments are confirmed without charging. Never enable this in production.');
}
