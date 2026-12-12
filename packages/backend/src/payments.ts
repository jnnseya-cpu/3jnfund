import { siteUrl } from '@3jn/shared/site';
import 'server-only';
import { randomUUID } from 'node:crypto';
import { and, eq, gt, lt, sql } from 'drizzle-orm';
import { getDb, schema } from './db';
import { getStripe, isStripeConfigured } from '@3jn/backend/stripe';
import { ApiError } from './http';
import { adjustAcu } from './wallet';
import { audit } from './audit';
import { emit, emitToStaff, L } from './comms';
import { createIntent, fetchStatus, isMobileProvider, providerEnabled, MOBILE_PROVIDERS, type MobileProvider } from './mobile-money';

/** How someone pays: card (Stripe) or mobile money (BitriPay, KODA). */
export type PayMethod = 'card' | MobileProvider;

/** Payment methods switched on for this site, card first. */
export function availableMethods(): PayMethod[] {
  return [...(isStripeConfigured() ? (['card'] as PayMethod[]) : []), ...MOBILE_PROVIDERS.filter(providerEnabled)];
}

/**
 * The method to use for a payment. `PAYMENTS_SIMULATE=true` confirms payments
 * instantly for local development and tests; it is ignored whenever any real
 * payment method is set up.
 */
export function resolveMethod(requested?: string | null): PayMethod | 'simulated' {
  const methods = availableMethods();
  if (!methods.length) {
    if (process.env.PAYMENTS_SIMULATE === 'true') return 'simulated';
    throw new ApiError(503, 'Payments are not available yet. Please try again later.', 'PAYMENTS_NOT_CONFIGURED');
  }
  if (!requested) return methods[0];
  if (!methods.includes(requested as PayMethod)) throw new ApiError(400, 'That payment method is not available.', 'METHOD_UNAVAILABLE');
  return requested as PayMethod;
}

/**
 * True only when payments are simulated for testing: switched on, and no real payment method at all is set up.
 * Founder payouts, refunds and royalty transfers use this same rule, so real money is never marked paid without a
 * transfer.
 */
export const paymentsSimulated = () => process.env.PAYMENTS_SIMULATE === 'true' && availableMethods().length === 0;

/** @deprecated use resolveMethod */
export const paymentMode = () => resolveMethod();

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
  method?: PayMethod;
  userId?: string;
}): Promise<{ id: string; url: string | null }> {
  const base = appUrl(opts.req);
  if (opts.method && opts.method !== 'card') return createMobileCheckout({ ...opts, provider: opts.method, base });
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
    success_url: `${base}${opts.successPath}${opts.successPath.includes('?') ? '&' : '?'}cs={CHECKOUT_SESSION_ID}`,
    cancel_url: `${base}${opts.cancelPath}`,
    // A checkout holds its place in the raise; an abandoned one frees it after two hours.
    expires_at: Math.floor(Date.now() / 1000) + 2 * 3600,
  });
  return { id: session.id, url: session.url };
}

/** Mobile money: one provider intent per checkout, recorded so the provider's status can be checked later. */
async function createMobileCheckout(o: {
  provider: MobileProvider;
  base: string;
  kind: 'investment' | 'topup' | 'royalty';
  refId: string;
  currency: string;
  lines: { name: string; amount: number }[];
  successPath: string;
  cancelPath: string;
  userId?: string;
}) {
  const rowId = randomUUID();
  const amountMinor = o.lines.reduce((a, l) => a + Math.round(l.amount * 100), 0);
  const back = (path: string) => `${o.base}${path}${path.includes('?') ? '&' : '?'}pp=${rowId}`;
  const intent = await createIntent(o.provider, {
    rowId,
    amountMinor,
    currency: o.currency,
    description: o.lines.map((l) => l.name).join(' + '),
    metadata: { kind: o.kind, ref_id: o.refId },
    successUrl: back(o.successPath),
    cancelUrl: back(o.cancelPath),
  });
  await getDb().insert(schema.providerPayments).values({
    id: rowId,
    provider: o.provider,
    intentId: intent.intentId,
    kind: o.kind,
    refId: o.refId,
    userId: o.userId ?? null,
    amountMinor,
    currency: o.currency,
    checkoutUrl: intent.checkoutUrl,
  });
  return { id: `${o.provider}:${intent.intentId}`, url: intent.checkoutUrl };
}

type ProviderRow = typeof schema.providerPayments.$inferSelect;

/**
 * Re-reads a mobile-money payment from its provider and applies the result:
 * confirms the investment, top-up or royalty payment once, or releases it if
 * the payment failed. Safe to call any number of times.
 */
export async function syncProviderPayment(row: ProviderRow): Promise<ProviderRow['status']> {
  if (row.status !== 'PENDING' || !isMobileProvider(row.provider)) return row.status;
  const fetched = await fetchStatus(row.provider, row.intentId);
  const { raw } = fetched;
  let { status } = fetched;
  const db = getDb();
  const pp = schema.providerPayments;
  // A payment for less than was asked, or in another currency, is not accepted as the full payment.
  const short = status === 'succeeded' && ((fetched.paidMinor !== null && fetched.paidMinor < row.amountMinor) || (fetched.currency !== null && fetched.currency !== row.currency.toUpperCase()));
  if (short) {
    status = 'failed';
    await audit({ action: 'payment.underpaid', entityType: 'provider_payment', entityId: row.id, details: { provider: row.provider, intentId: row.intentId, expected: row.amountMinor, paid: fetched.paidMinor, currency: fetched.currency } });
    await emitToStaff(
      'payments.manual_refund_needed',
      L('A mobile-money payment was short', 'Un paiement mobile money est incomplet', { es: 'Un pago por dinero móvil está incompleto', pt: 'Um pagamento por dinheiro móvel ficou incompleto', sw: 'Malipo ya pesa kwa simu hayakukamilika', ar: 'دفعة عبر محفظة الهاتف المحمول غير مكتملة' }),
      L(`${row.provider} payment ${row.intentId} was for less than asked (or another currency), so it was not applied. Refund what was paid.`, `Le paiement ${row.provider} ${row.intentId} est inférieur au montant demandé (ou dans une autre devise) : il n’a pas été appliqué. Remboursez ce qui a été payé.`),
      '/dashboard/admin/payouts',
      ['ADMIN', 'SUPER_ADMIN', 'ACCOUNTING_OPERATOR']
    );
  }
  if (status === 'pending') {
    await db.update(pp).set({ providerStatus: raw.slice(0, 40), updatedAt: new Date() }).where(eq(pp.id, row.id));
    return 'PENDING';
  }
  // Claim the row so concurrent webhooks and checks apply the outcome once.
  const [claimed] = await db
    .update(pp)
    .set({ status: status === 'succeeded' ? 'SUCCEEDED' : 'FAILED', providerStatus: raw.slice(0, 40), updatedAt: new Date() })
    .where(and(eq(pp.id, row.id), eq(pp.status, 'PENDING')))
    .returning();
  if (!claimed) return (await db.select().from(pp).where(eq(pp.id, row.id)))[0]?.status ?? row.status;
  const ref = `${row.provider}:${row.intentId}`;
  try {
    if (status === 'succeeded') {
      if (row.kind === 'investment') await confirmInvestment(row.refId, ref);
      else if (row.kind === 'topup') {
        const [userId, acu] = row.refId.split(':');
        await confirmTopup(userId, Number(acu), ref);
      } else if (row.kind === 'royalty') {
        const { confirmRoyaltyFunding } = await import('./royalty');
        await confirmRoyaltyFunding(row.refId, ref);
      }
    } else if (row.kind === 'investment') {
      await cancelInvestment(row.refId);
    }
  } catch (e) {
    // Put it back so the next check retries.
    await db.update(pp).set({ status: 'PENDING', updatedAt: new Date() }).where(eq(pp.id, row.id));
    throw e;
  }
  return claimed.status;
}

/** Scheduled catch-up for payments whose webhook never arrived. */
export async function reconcileProviderPayments(now = new Date()) {
  const pp = schema.providerPayments;
  const rows = await getDb()
    .select()
    .from(pp)
    .where(and(eq(pp.status, 'PENDING'), lt(pp.createdAt, new Date(now.getTime() - 60_000)), gt(pp.createdAt, new Date(now.getTime() - 7 * 86400_000))))
    .limit(200);
  let confirmed = 0;
  let failed = 0;
  for (const r of rows) {
    try {
      const s = await syncProviderPayment(r);
      if (s === 'SUCCEEDED') confirmed++;
      if (s === 'FAILED') failed++;
    } catch (e) {
      console.error('[payments] could not check', r.provider, r.intentId, e instanceof Error ? e.message : e);
    }
  }
  return { checked: rows.length, confirmed, failed };
}

/** Marks an investment paid and updates the project totals. Safe to call more than once. */
export async function confirmInvestment(investmentId: string, paymentReference: string) {
  const db = getDb();
  const result = await db.transaction(async (tx) => {
    const [inv] = await tx.select().from(schema.investments).where(eq(schema.investments.id, investmentId)).for('update');
    if (!inv) throw new ApiError(404, 'Investment not found.');
    // Only a payment still being waited for is counted. A paid, refunded or held investment is never counted again
    // (a replayed checkout or webhook would otherwise add it to the raise a second time).
    if (!['CREATED', 'PAYMENT_PENDING', 'CANCELLED'].includes(inv.status)) return null;

    // One payment at a time per raise, so the target is never passed by payments landing together.
    const [current] = await tx.select().from(schema.projects).where(eq(schema.projects.id, inv.projectId)).for('update');

    await tx
      .update(schema.investments)
      .set({ status: 'PAID', paymentReference, updatedAt: new Date() })
      .where(eq(schema.investments.id, inv.id));

    // A payment that lands after its raise stopped taking money (closed, withdrawn, or already full) does not
    // count towards it: it is refunded below.
    const closed = current && (!!current.outcome || !['LIVE', 'FUNDED'].includes(current.status));
    const full = current && current.fundingTarget > 0 && current.raisedAmount + inv.amount > current.fundingTarget;
    if (current && (closed || full)) return { inv: { ...inv, status: 'PAID' as const, paymentReference }, project: current, late: true, full: !closed && full };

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
    return { inv, project, late: false, full: false };
  });

  if (result?.late) {
    const { refundInvestment } = await import('./lifecycle');
    await audit({ actorId: result.inv.investorId, action: 'investment.paid_late', entityType: 'investment', entityId: result.inv.id, details: { amount: result.inv.amount, projectId: result.project.id, status: result.project.status, paymentReference } });
    await refundInvestment(result.inv, result.project.title, result.full ? 'full' : 'withdrawn').catch(async (e) => {
      // The daily job does not cover this case, so staff are told to refund it by hand.
      await audit({ action: 'refund.failed', entityType: 'investment', entityId: result.inv.id, details: { error: e instanceof Error ? e.message : String(e), late: true } });
      await emitToStaff(
        'payments.manual_refund_needed',
        L('Refund a late payment', 'Rembourser un paiement tardif', { es: 'Reembolsar un pago tardío', pt: 'Reembolsar um pagamento tardio', sw: 'Rejesha malipo yaliyochelewa', ar: 'استرداد دفعة متأخرة' }),
        L(
          `A payment of ${result.inv.amount.toLocaleString('en-US')} for ${result.project.title} arrived after the raise stopped taking money, and the automatic refund failed. Refund the investor by hand (investment ${result.inv.id}).`,
          `Un paiement de ${result.inv.amount.toLocaleString('fr-FR')} pour ${result.project.title} est arrivé après la fin de la collecte, et le remboursement automatique a échoué. Remboursez l’investisseur manuellement (investissement ${result.inv.id}).`,
        ),
        '/dashboard/admin/investments',
        ['ADMIN', 'SUPER_ADMIN', 'ACCOUNTING_OPERATOR'],
      );
    });
    return result;
  }
  if (result) {
    const { inv, project } = result;
    await emit('investment.confirmed', inv.investorId, L('Investment confirmed', 'Investissement confirmé', { es: 'Inversión confirmada', pt: 'Investimento confirmado', sw: 'Uwekezaji umethibitishwa', ar: 'تم تأكيد الاستثمار' }), L(`Your investment in ${project.title} is confirmed.`, `Votre investissement dans ${project.title} est confirmé.`, { es: `Su inversión en ${project.title} está confirmada.`, pt: `O seu investimento em ${project.title} está confirmado.`, sw: `Uwekezaji wako katika ${project.title} umethibitishwa.`, ar: `تم تأكيد استثمارك في ${project.title}.` }), '/dashboard/portfolio');
    await emit('raise.investment_received', project.ownerId, L('New investment received', 'Nouvel investissement reçu', { es: 'Nueva inversión recibida', pt: 'Novo investimento recebido', sw: 'Uwekezaji mpya umepokelewa', ar: 'تم استلام استثمار جديد' }), L(`${project.title} received a new investment.`, `${project.title} a reçu un nouvel investissement.`, { es: `${project.title} recibió una nueva inversión.`, pt: `${project.title} recebeu um novo investimento.`, sw: `${project.title} imepokea uwekezaji mpya.`, ar: `تلقّى ${project.title} استثمارًا جديدًا.` }), '/dashboard');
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
  const credited = await db.transaction(async (tx) => {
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
  if (credited) {
    // Only for a new credit: a repeated confirmation of the same payment sends nothing.
    await audit({ actorId: userId, action: 'wallet.topup', entityType: 'user', entityId: userId, details: { acu, paymentReference } });
    await emit(
      'wallet.credits_added',
      userId,
      L('AI credits added', 'Crédits IA ajoutés', { es: 'Créditos de IA añadidos', pt: 'Créditos de IA adicionados', sw: 'Krediti za AI zimeongezwa', ar: 'تمت إضافة أرصدة الذكاء الاصطناعي' }),
      L(
        `Thank you for your payment. ${acu.toLocaleString('en-US')} AI credits were added to your wallet (reference ${paymentReference}).`,
        `Merci pour votre paiement. ${acu.toLocaleString('fr-FR')} crédits IA ont été ajoutés à votre portefeuille (référence ${paymentReference}).`,
        {
          es: `Gracias por su pago. Se han añadido ${acu.toLocaleString('es-ES')} créditos de IA a su monedero (referencia ${paymentReference}).`,
          pt: `Obrigado pelo seu pagamento. Foram adicionados ${acu.toLocaleString('pt-PT')} créditos de IA à sua carteira (referência ${paymentReference}).`,
          sw: `Asante kwa malipo yako. Krediti za AI ${acu.toLocaleString('sw-KE')} zimeongezwa kwenye pochi yako (kumbukumbu ${paymentReference}).`,
          ar: `شكرًا على الدفع. تمت إضافة ${acu.toLocaleString('en-US')} من أرصدة الذكاء الاصطناعي إلى محفظتك (المرجع ${paymentReference}).`,
        }
      ),
      '/dashboard/wallet'
    );
  }
  return credited;
}

/**
 * Applies a paid Stripe Checkout session: credits a top-up, confirms an investment or a
 * royalty payment. Used by the webhook, by the return from Stripe and by reconciliation,
 * so a missed or failed webhook never leaves a paid customer without what they bought.
 * Safe to repeat: each confirmation ignores a payment it has already recorded.
 */
export async function applyStripeCheckout(s: { id: string; payment_status: string | null; status?: string | null; payment_intent?: string | { id: string } | null; metadata?: Record<string, string> | null }) {
  if (s.payment_status !== 'paid') return 'unpaid' as const;
  const ref = typeof s.payment_intent === 'string' ? s.payment_intent : s.payment_intent?.id ?? s.id;
  const kind = s.metadata?.kind;
  const refId = s.metadata?.refId;
  if (!kind || !refId) return 'ignored' as const;
  if (kind === 'investment') {
    await confirmInvestment(refId, ref);
  } else if (kind === 'royalty') {
    const { confirmRoyaltyFunding } = await import('./royalty');
    await confirmRoyaltyFunding(refId, ref);
  } else if (kind === 'topup') {
    const [userId, acu] = refId.split(':');
    if (!userId || !(Number(acu) > 0)) return 'ignored' as const;
    await confirmTopup(userId, Number(acu), ref);
  } else {
    return 'ignored' as const;
  }
  return 'applied' as const;
}

/**
 * Looks up Stripe Checkout sessions from the last `sinceHours` hours and applies every paid one.
 * Already-applied payments are skipped by the confirmations themselves.
 */
export async function reconcileStripeCheckouts(sinceHours = 72) {
  if (!isStripeConfigured()) return { checked: 0, applied: 0 };
  const created = { gte: Math.floor(Date.now() / 1000) - sinceHours * 3600 };
  let checked = 0;
  let applied = 0;
  for await (const s of getStripe().checkout.sessions.list({ created, limit: 100, status: 'complete' })) {
    if (++checked > 500) break;
    try {
      if ((await applyStripeCheckout(s as never)) === 'applied') applied++;
    } catch (e) {
      console.error('[payments] could not apply checkout', s.id, e instanceof Error ? e.message : e);
    }
  }
  return { checked, applied };
}

if (process.env.PAYMENTS_SIMULATE === 'true' && !isStripeConfigured() && !MOBILE_PROVIDERS.some(providerEnabled)) {
  console.warn('[payments] PAYMENTS_SIMULATE is on: payments are confirmed without charging. Never enable this in production.');
}
