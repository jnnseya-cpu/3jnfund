import 'server-only';
import { and, eq, inArray, isNull, lt, or, sql } from 'drizzle-orm';
import { getDb, schema } from './db';
import { getStripe, isStripeConfigured } from '@3jn/backend/stripe';
import { audit } from './audit';
import { emit, emitToStaff, L } from './comms';
import { isMobileProvider, refund as refundMobile } from './mobile-money';
import { royaltyActivation } from './royalty';
import { createRaiseAgreements, payoutBlockers } from './documents';

/**
 * Automated funding lifecycle (run from the scheduled cron endpoint):
 *  1. Close raises that hit their target or passed their closing date.
 *  2. Successful raise -> pay the founder (amount raised minus the success fee).
 *  3. Failed raise -> refund every investor in full (investment + processing fee).
 *  4. Cancel checkouts left unpaid for 24 hours.
 *  5. Retry payouts that were waiting for the founder's payout account.
 *
 * Money rules (also shown to users):
 *  - The founder's 5% success fee is built into the target: target = request x 1.05.
 *    On payout the platform keeps raised x 0.05 / 1.05, so a fully funded raise
 *    pays the founder exactly the amount they asked for.
 *  - Investors' 2% processing fee is platform revenue, and is refunded if the raise fails.
 */

export { payoutSplit } from './lifecycle-math';
import { payoutSplit } from './lifecycle-math';

/** A raise succeeds if it reaches the founder's minimum (when set) or otherwise the full target. */
export function raiseSucceeded(p: { raisedAmount: number; fundingTarget: number; minimumFundingThreshold: number }) {
  return p.minimumFundingThreshold > 0 ? p.raisedAmount >= p.minimumFundingThreshold : p.raisedAmount >= p.fundingTarget && p.fundingTarget > 0;
}

const simulated = () => !isStripeConfigured() && process.env.PAYMENTS_SIMULATE === 'true';

async function attemptPayout(payoutId: string) {
  const db = getDb();
  const [row] = await db
    .select({ payout: schema.payouts, owner: schema.users, title: schema.projects.title, slug: schema.projects.slug })
    .from(schema.payouts)
    .innerJoin(schema.users, eq(schema.payouts.ownerId, schema.users.id))
    .innerJoin(schema.projects, eq(schema.payouts.projectId, schema.projects.id))
    .where(eq(schema.payouts.id, payoutId));
  if (!row || row.payout.status === 'PAID') return;
  const { payout, owner } = row;

  // Funds go out only once the founder has signed the issuer agreement and the required company documents are accepted.
  const blockers = await payoutBlockers(payout.projectId);
  if (blockers.signature || blockers.documents.length) {
    const status = blockers.signature ? 'WAITING_FOR_SIGNATURE' : 'WAITING_FOR_DOCUMENTS';
    if (payout.status !== status) {
      await db.update(schema.payouts).set({ status, updatedAt: new Date() }).where(eq(schema.payouts.id, payout.id));
      if (status === 'WAITING_FOR_DOCUMENTS') {
        await emit('payout.waiting_for_documents', owner.id, L('Documents needed before your payout', 'Documents requis avant votre versement'), L(`${row.title} was funded. We still need: ${blockers.documents.join(', ')}.`, `${row.title} est financé. Il nous manque encore : ${blockers.documents.join(', ')}.`), '/dashboard/documents');
      }
    }
    return;
  }

  if (simulated()) {
    await db.update(schema.payouts).set({ status: 'PAID', transferReference: `SIMULATED-${payout.id}`, paidAt: new Date(), updatedAt: new Date(), error: null }).where(eq(schema.payouts.id, payout.id));
  } else if (!isStripeConfigured()) {
    await db.update(schema.payouts).set({ status: 'FAILED', error: 'Payments are not configured.', updatedAt: new Date() }).where(eq(schema.payouts.id, payout.id));
    return;
  } else if (!owner.stripeAccountId || owner.stripeConnectStatus !== 'COMPLETED') {
    if (payout.status !== 'WAITING_FOR_ACCOUNT') {
      await db.update(schema.payouts).set({ status: 'WAITING_FOR_ACCOUNT', updatedAt: new Date() }).where(eq(schema.payouts.id, payout.id));
      await emit('payout.connect_account', owner.id, L('Connect your payout account', 'Connectez votre compte de versement'), L(`${row.title} was funded. Connect your bank account to receive your funds.`, `${row.title} est financé. Connectez votre compte bancaire pour recevoir vos fonds.`), '/dashboard/account?tab=payouts');
    }
    return;
  } else {
    try {
      const transfer = await getStripe().transfers.create(
        { amount: payout.netAmount * 100, currency: payout.currency.toLowerCase(), destination: owner.stripeAccountId, metadata: { payoutId: payout.id, projectId: payout.projectId } },
        { idempotencyKey: `payout-${payout.id}` }
      );
      await db.update(schema.payouts).set({ status: 'PAID', transferReference: transfer.id, paidAt: new Date(), updatedAt: new Date(), error: null }).where(eq(schema.payouts.id, payout.id));
    } catch (e) {
      await db.update(schema.payouts).set({ status: 'FAILED', error: e instanceof Error ? e.message.slice(0, 500) : 'Transfer failed', updatedAt: new Date() }).where(eq(schema.payouts.id, payout.id));
      await audit({ action: 'payout.failed', entityType: 'payout', entityId: payout.id, details: { error: String(e) } });
      return;
    }
  }
  await emit('payout.sent', owner.id, L('Funds sent', 'Fonds envoyés'), L(`Your payout for ${row.title} is on its way to your bank account.`, `Votre versement pour ${row.title} est en route vers votre compte bancaire.`), '/dashboard');
  await audit({ action: 'payout.paid', entityType: 'payout', entityId: payout.id, details: { net: payout.netAmount, fee: payout.successFee } });
}

async function refundInvestment(inv: typeof schema.investments.$inferSelect, title: string) {
  const db = getDb();
  const total = inv.amount + inv.processingFee;
  const ref = inv.paymentReference ?? '';
  const [providerName, intentId] = ref.split(':');
  if (isMobileProvider(providerName) && intentId) {
    // Mobile money: BitriPay refunds the payer; KODA payments are refunded by a person.
    const pp = schema.providerPayments;
    const [row] = await db.select().from(pp).where(and(eq(pp.provider, providerName), eq(pp.intentId, intentId)));
    if (!row) throw new Error(`No mobile-money payment for investment ${inv.id}`);
    const r = await refundMobile(providerName, intentId, row.id, `${title} did not reach its minimum`);
    if (!r.automatic) {
      await db.update(pp).set({ status: 'REFUND_MANUAL', updatedAt: new Date() }).where(eq(pp.id, row.id));
      // HELD: money to be returned by hand; staff mark it refunded (and the investor is told) once done.
      await db.update(schema.investments).set({ status: 'HELD', updatedAt: new Date() }).where(eq(schema.investments.id, inv.id));
      await emitToStaff(
        'payments.manual_refund_needed',
        L('Refund an investor by mobile money', 'Rembourser un investisseur par mobile money'),
        L(
          `${title} did not reach its minimum. Refund $${total.toLocaleString('en-US')} to the investor's mobile-money account (KODA payment ${intentId}), then mark it refunded.`,
          `${title} n’a pas atteint son minimum. Remboursez ${total.toLocaleString('fr-FR')} $ sur le compte mobile money de l’investisseur (paiement KODA ${intentId}), puis marquez-le comme remboursé.`
        ),
        '/dashboard/admin/payouts',
        ['ADMIN', 'SUPER_ADMIN', 'ACCOUNTING_OPERATOR']
      );
      return;
    }
    await db.update(pp).set({ status: 'REFUNDED', refundReference: r.reference ?? null, updatedAt: new Date() }).where(eq(pp.id, row.id));
  } else if (!simulated()) {
    if (!isStripeConfigured()) throw new Error('Payments are not configured.');
    // The webhook stores the PaymentIntent id; older rows may hold the Checkout Session id.
    const paymentIntent = ref.startsWith('pi_') ? ref : ref.startsWith('cs_') ? String((await getStripe().checkout.sessions.retrieve(ref)).payment_intent) : null;
    if (!paymentIntent) throw new Error(`No payment reference for investment ${inv.id}`);
    await getStripe().refunds.create({ payment_intent: paymentIntent, metadata: { investmentId: inv.id } }, { idempotencyKey: `refund-${inv.id}` });
  }
  await db.update(schema.investments).set({ status: 'REFUNDED', updatedAt: new Date() }).where(eq(schema.investments.id, inv.id));
  await emit('investment.refunded', inv.investorId, L('Investment refunded', 'Investissement remboursé'), L(`${title} did not reach its minimum, so your ${total.toLocaleString('en-GB')} payment (including fees) has been refunded in full.`, `${title} n’a pas atteint son minimum : votre paiement de ${total.toLocaleString('fr-FR')} (frais compris) vous a été intégralement remboursé.`), '/dashboard/portfolio');
}

export async function runLifecycle(now = new Date()) {
  const db = getDb();
  const p = schema.projects;
  const summary = { closedSuccess: 0, closedFailed: 0, payoutsPaid: 0, payoutsWaiting: 0, refunds: 0, refundErrors: 0, checkoutsCancelled: 0 };

  // 1-3. Raises to close: fully funded, or past their closing date.
  const due = await db
    .select()
    .from(p)
    .where(and(isNull(p.outcome), or(eq(p.status, 'FUNDED'), and(eq(p.status, 'LIVE'), lt(p.endDate, now)))));

  for (const project of due) {
    if (raiseSucceeded(project)) {
      const split = payoutSplit(project.raisedAmount);
      await db.transaction(async (tx) => {
        // Royalty raises: the revenue-share contract takes effect at close and periods start running.
        const royalty = project.type === 'Royalty' ? royaltyActivation(project, now) : {};
        await tx.update(p).set({ status: 'FUNDED', outcome: 'SUCCESS', closedAt: now, updatedAt: now, ...royalty }).where(eq(p.id, project.id));
        await tx
          .insert(schema.payouts)
          .values({ projectId: project.id, ownerId: project.ownerId, currency: project.currency, grossAmount: split.gross, successFee: split.successFee, netAmount: split.net })
          .onConflictDoNothing();
      });
      summary.closedSuccess++;
      await createRaiseAgreements(project.id);
      await emit('raise.succeeded', project.ownerId, L('Your raise succeeded', 'Votre levée a réussi'), L(`${project.title} raised ${project.raisedAmount.toLocaleString('en-GB')} ${project.currency}. We are sending you ${split.net.toLocaleString('en-GB')} ${project.currency} after the ${split.successFee.toLocaleString('en-GB')} success fee.`, `${project.title} a levé ${project.raisedAmount.toLocaleString('fr-FR')} ${project.currency}. Nous vous verserons ${split.net.toLocaleString('fr-FR')} ${project.currency} après la commission de succès de ${split.successFee.toLocaleString('fr-FR')}.`), '/dashboard');
      await audit({ action: 'raise.succeeded', entityType: 'project', entityId: project.id, details: { ...split } });
    } else {
      await db.update(p).set({ status: 'CLOSED', outcome: 'FAILED', closedAt: now, updatedAt: now }).where(eq(p.id, project.id));
      summary.closedFailed++;
      await emit('raise.failed', project.ownerId, L('Your raise has closed', 'Votre levée est clôturée'), L(`${project.title} did not reach its minimum, so all investors are being refunded. You can relaunch with new terms.`, `${project.title} n’a pas atteint son minimum : tous les investisseurs sont remboursés. Vous pouvez relancer avec de nouvelles conditions.`), '/dashboard');
      await audit({ action: 'raise.failed', entityType: 'project', entityId: project.id, details: { raised: project.raisedAmount } });
    }
  }

  // Refunds for failed raises (retried until every payment is refunded).
  const toRefund = await db
    .select({ inv: schema.investments, title: p.title })
    .from(schema.investments)
    .innerJoin(p, eq(schema.investments.projectId, p.id))
    .where(and(eq(p.outcome, 'FAILED'), eq(schema.investments.status, 'PAID')))
    .limit(200);
  for (const { inv, title } of toRefund) {
    try {
      await refundInvestment(inv, title);
      summary.refunds++;
    } catch (e) {
      summary.refundErrors++;
      await audit({ action: 'refund.failed', entityType: 'investment', entityId: inv.id, details: { error: e instanceof Error ? e.message : String(e) } });
    }
  }

  // 4. Abandoned checkouts.
  const cancelled = await db
    .update(schema.investments)
    .set({ status: 'CANCELLED', updatedAt: now })
    .where(and(eq(schema.investments.status, 'PAYMENT_PENDING'), lt(schema.investments.createdAt, new Date(now.getTime() - 24 * 3600_000))))
    .returning({ id: schema.investments.id });
  summary.checkoutsCancelled = cancelled.length;

  // 2 & 5. Pay out (new payouts, and retries of waiting/failed ones).
  const pending = await db.select({ id: schema.payouts.id }).from(schema.payouts).where(inArray(schema.payouts.status, ['PENDING', 'WAITING_FOR_ACCOUNT', 'WAITING_FOR_SIGNATURE', 'WAITING_FOR_DOCUMENTS', 'FAILED'])).limit(100);
  for (const { id } of pending) await attemptPayout(id);
  const [{ paid, waiting }] = await db
    .select({
      paid: sql<number>`count(*) filter (where ${schema.payouts.status} = 'PAID' and ${schema.payouts.paidAt} >= ${now})::int`,
      waiting: sql<number>`count(*) filter (where ${schema.payouts.status} = 'WAITING_FOR_ACCOUNT')::int`,
    })
    .from(schema.payouts);
  summary.payoutsPaid = paid;
  summary.payoutsWaiting = waiting;
  return summary;
}
