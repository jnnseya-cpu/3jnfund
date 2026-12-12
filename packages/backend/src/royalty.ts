import 'server-only';
import { paymentsSimulated } from './payments';
import { and, asc, eq, inArray, isNull, lt, ne, sql } from 'drizzle-orm';
import { getDb, schema } from './db';
import { getStripe, isStripeConfigured } from '@3jn/backend/stripe';
import { ApiError } from './http';
import { audit } from './audit';
import { emit, emitToStaff, L, type Text } from './comms';
import { addMonths, allocatePeriod, majorToMinor, multipleToHundredths, pctToBps, periodBounds } from '@3jn/shared/royalty-math';

/**
 * Royalty / revenue-share servicing (spec section 8).
 *
 * When a royalty raise closes successfully its contract becomes ACTIVE. Each
 * period then runs:
 *   OPEN              the period is running, or has ended and awaits the founder's report
 *   EVIDENCE_RECEIVED the founder reported the basis with evidence
 *   RECONCILED        an independent reviewer (AI auditor or staff) checked it
 *   PAYABLE           approved; entitlements calculated; founder must fund the payout
 *   PAYING            funds received; remitting to each investor
 *   SETTLED           every entitlement is paid, carried forward, or nil
 * with OVERDUE (no report by the due date) and DISPUTED (a reviewer found a problem).
 *
 * Founders can never approve their own figures. A zero period still needs
 * evidence, so "no revenue" is kept separate from "no report". Each holder's
 * entitlement is unique per period, so a holder is never paid twice.
 */

const simulated = () => paymentsSimulated();
const STAFF_ALERT_ROLES = ['ADMIN', 'SUPER_ADMIN', 'COMPLIANCE_OFFICER', 'ACCOUNTING_OPERATOR'] as const;
const DONE_ENTITLEMENT = ['PAID', 'CARRIED_FORWARD', 'ROLLED_FORWARD', 'NIL'];

type Project = typeof schema.projects.$inferSelect;
type Period = typeof schema.royaltyPeriods.$inferSelect;

async function notifyStaff(title: Text, description: Text, link: string) {
  await emitToStaff('royalty.staff_review', title, description, link, [...STAFF_ALERT_ROLES]);
}

const money = (minor: bigint | number, currency: string) => `${(Number(minor) / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${currency}`;
const moneyIn = (minor: bigint | number, currency: string, locale: string) => `${(Number(minor) / 100).toLocaleString(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${currency}`;
const moneyFr = (minor: bigint | number, currency: string) => moneyIn(minor, currency, 'fr-FR');

/* -------------------------------------------------------------------------- */
/* Activation and periods                                                      */
/* -------------------------------------------------------------------------- */

/** Values to store on a royalty project when its raise succeeds. */
export function royaltyActivation(p: Pick<Project, 'royaltyTermMonths' | 'royaltyCommencementMonths'>, now: Date) {
  const start = addMonths(now, p.royaltyCommencementMonths);
  return { royaltyStatus: 'ACTIVE', royaltyStartAt: start, royaltyEndAt: addMonths(start, p.royaltyTermMonths) };
}

/** Creates rows for every period that has started. Safe to run repeatedly. */
export async function ensurePeriods(p: Project, now: Date) {
  if (p.royaltyStatus !== 'ACTIVE' || !p.royaltyStartAt || !p.royaltyEndAt) return 0;
  const db = getDb();
  const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(schema.royaltyPeriods).where(eq(schema.royaltyPeriods.projectId, p.id));
  let created = 0;
  for (let index = n; index < 1000; index++) {
    const b = periodBounds(p.royaltyStartAt, p.royaltyEndAt, p.royaltyPayoutFrequency, index);
    if (b.start >= p.royaltyEndAt || b.start > now) break;
    const rows = await db
      .insert(schema.royaltyPeriods)
      .values({
        projectId: p.id,
        index,
        periodStart: b.start,
        periodEnd: b.end,
        dueAt: new Date(b.end.getTime() + p.royaltyGraceDays * 86400_000),
        isFinal: b.isFinal,
        currency: p.currency,
        basis: p.royaltyPayoutBasis,
        rateBps: Number(pctToBps(p.profitShareOffered)),
      })
      .onConflictDoNothing()
      .returning({ id: schema.royaltyPeriods.id });
    created += rows.length;
    if (b.isFinal) break;
  }
  return created;
}

/** Holders of a royalty project with their principal and what they have already been allocated. */
export async function royaltyHolders(projectId: string) {
  const db = getDb();
  const credited = await db
    .select({ investorId: schema.investments.investorId, amount: sql<string>`sum(${schema.investments.amount})::text` })
    .from(schema.investments)
    .where(and(eq(schema.investments.projectId, projectId), eq(schema.investments.status, 'PAID')))
    .groupBy(schema.investments.investorId);
  const prior = await db
    .select({
      investorId: schema.royaltyEntitlements.investorId,
      received: sql<string>`coalesce(sum(${schema.royaltyEntitlements.allocatedMinor}), 0)::text`,
      carried: sql<string>`coalesce(sum(${schema.royaltyEntitlements.payableMinor}) filter (where ${schema.royaltyEntitlements.status} = 'CARRIED_FORWARD'), 0)::text`,
    })
    .from(schema.royaltyEntitlements)
    .where(eq(schema.royaltyEntitlements.projectId, projectId))
    .groupBy(schema.royaltyEntitlements.investorId);
  const byInvestor = new Map(prior.map((r) => [r.investorId, r]));
  return credited.map((c) => ({
    investorId: c.investorId,
    creditedMinor: majorToMinor(Number(c.amount)),
    receivedMinor: BigInt(byInvestor.get(c.investorId)?.received ?? '0'),
    carriedInMinor: BigInt(byInvestor.get(c.investorId)?.carried ?? '0'),
  }));
}

async function loadPeriod(periodId: string) {
  const [row] = await getDb()
    .select({ period: schema.royaltyPeriods, project: schema.projects })
    .from(schema.royaltyPeriods)
    .innerJoin(schema.projects, eq(schema.royaltyPeriods.projectId, schema.projects.id))
    .where(eq(schema.royaltyPeriods.id, periodId));
  if (!row) throw new ApiError(404, 'Period not found.', 'NOT_FOUND');
  return row;
}

/* -------------------------------------------------------------------------- */
/* Founder: report the period                                                  */
/* -------------------------------------------------------------------------- */

export async function submitEvidence(opts: {
  periodId: string;
  userId: string;
  grossReceipts: number;
  deductions: number;
  evidenceFileIds: string[];
  note?: string;
  now?: Date;
}) {
  const now = opts.now ?? new Date();
  const db = getDb();
  const { period, project } = await loadPeriod(opts.periodId);
  if (project.ownerId !== opts.userId) throw new ApiError(403, 'Only the project owner can report this period.', 'FORBIDDEN');
  if (period.periodEnd > now) throw new ApiError(409, 'This period has not ended yet. You can report it from ' + period.periodEnd.toISOString().slice(0, 10) + '.', 'PERIOD_NOT_ENDED');
  if (!['OPEN', 'OVERDUE', 'EVIDENCE_RECEIVED', 'RECONCILED', 'DISPUTED'].includes(period.status)) {
    throw new ApiError(409, 'This period has already been approved, so its figures are locked.', 'PERIOD_LOCKED');
  }
  if (opts.deductions > opts.grossReceipts) throw new ApiError(400, 'Deductions cannot be larger than the gross amount.', 'INVALID_BASIS');
  if (!opts.evidenceFileIds.length) throw new ApiError(400, 'Attach evidence such as bank statements, invoices or sales reports. A period with no revenue still needs evidence.', 'EVIDENCE_REQUIRED');

  const files = await db
    .select({ id: schema.files.id, name: schema.files.filename, ownerId: schema.files.ownerId })
    .from(schema.files)
    .where(inArray(schema.files.id, opts.evidenceFileIds));
  if (files.length !== opts.evidenceFileIds.length || files.some((f) => f.ownerId !== opts.userId)) {
    throw new ApiError(400, 'One of the evidence files was not found.', 'INVALID_EVIDENCE');
  }

  const gross = majorToMinor(opts.grossReceipts);
  const deductions = majorToMinor(opts.deductions);
  const [updated] = await db
    .update(schema.royaltyPeriods)
    .set({
      status: 'EVIDENCE_RECEIVED',
      grossReceiptsMinor: gross,
      deductionsMinor: deductions,
      basisMinor: gross - deductions,
      evidence: files.map((f) => ({ fileId: f.id, name: f.name })),
      note: opts.note ?? null,
      submittedBy: opts.userId,
      submittedAt: now,
      reconciliation: null,
      reconciledAt: null,
      disputeReason: null,
      updatedAt: now,
    })
    .where(eq(schema.royaltyPeriods.id, period.id))
    .returning();
  await audit({ actorId: opts.userId, action: 'royalty.evidence_submitted', entityType: 'royalty_period', entityId: period.id, details: { basisMinor: String(gross - deductions), files: files.length } });
  return updated;
}

/* -------------------------------------------------------------------------- */
/* Reviewer: reconcile, approve or dispute                                     */
/* -------------------------------------------------------------------------- */

/** Saves an audit's findings, only if the report it read is still the current one (not resubmitted meanwhile). */
export async function recordReconciliation(periodId: string, findings: Record<string, unknown>, consistent: boolean, submittedAt?: Date | null) {
  await getDb()
    .update(schema.royaltyPeriods)
    .set({ reconciliation: findings, reconciledAt: new Date(), ...(consistent ? { status: 'RECONCILED' } : {}), updatedAt: new Date() })
    .where(
      and(
        eq(schema.royaltyPeriods.id, periodId),
        inArray(schema.royaltyPeriods.status, ['EVIDENCE_RECEIVED', 'RECONCILED']),
        submittedAt ? eq(schema.royaltyPeriods.submittedAt, submittedAt) : undefined
      )
    );
}

/**
 * Approves a reported period: calculates every holder's entitlement and asks
 * the founder to fund the payout. The approver is a staff member or the AI
 * auditor, never the founder or whoever submitted the figures.
 */
export async function approvePeriod(opts: { periodId: string; approverId: string | null; agentRunId?: string | null; now?: Date; submittedAt?: string | null }) {
  const now = opts.now ?? new Date();
  const db = getDb();
  const { project } = await loadPeriod(opts.periodId);
  if (opts.approverId && (opts.approverId === project.ownerId)) throw new ApiError(403, 'The project owner cannot approve their own figures.', 'APPROVAL_SEPARATION');
  if (!opts.approverId && !opts.agentRunId) throw new ApiError(400, 'An approver is required.');

  const result = await db.transaction(async (tx) => {
    const [period] = await tx.select().from(schema.royaltyPeriods).where(eq(schema.royaltyPeriods.id, opts.periodId)).for('update');
    if (!['EVIDENCE_RECEIVED', 'RECONCILED', 'DISPUTED'].includes(period.status)) {
      throw new ApiError(409, period.status === 'OPEN' || period.status === 'OVERDUE' ? 'Nothing to approve: the founder has not reported this period with evidence yet.' : 'This period is already approved.', 'NOT_APPROVABLE');
    }
    // An approval is for the figures that were reviewed: if the founder reported again since, it no longer applies.
    if (opts.submittedAt !== undefined && (period.submittedAt?.toISOString() ?? null) !== opts.submittedAt) {
      throw new ApiError(409, 'The founder changed this report after it was reviewed. It needs reviewing again.', 'REPORT_CHANGED');
    }
    if (opts.approverId && opts.approverId === period.submittedBy) throw new ApiError(403, 'Whoever submitted the figures cannot approve them.', 'APPROVAL_SEPARATION');
    if (period.basisMinor === null || !period.evidence.length) throw new ApiError(409, 'Unsettled data: the period needs a reported amount and evidence before approval.', 'UNSETTLED_DATA');

    const holders = await royaltyHolders(project.id);
    const alloc = allocatePeriod({
      basisMinor: period.basisMinor,
      rateBps: BigInt(period.rateBps),
      targetMinor: majorToMinor(project.fundingTarget),
      capHundredths: project.royaltyRepaymentCap > 0 ? multipleToHundredths(project.royaltyRepaymentCap) : null,
      holders,
      isFinal: period.isFinal,
    });

    // Carried-forward balances move into this period's entitlements.
    await tx
      .update(schema.royaltyEntitlements)
      .set({ status: 'ROLLED_FORWARD', updatedAt: now })
      .where(and(eq(schema.royaltyEntitlements.projectId, project.id), eq(schema.royaltyEntitlements.status, 'CARRIED_FORWARD')));

    for (const r of alloc.results) {
      const h = holders.find((x) => x.investorId === r.investorId)!;
      if (r.payableMinor === 0n && r.grossMinor === 0n && h.carriedInMinor === 0n) {
        // Still recorded, so a zero period is visible to the holder.
      }
      await tx
        .insert(schema.royaltyEntitlements)
        .values({
          periodId: period.id,
          projectId: project.id,
          investorId: r.investorId,
          currency: project.currency,
          creditedMinor: h.creditedMinor,
          targetMinor: majorToMinor(project.fundingTarget),
          grossMinor: r.grossMinor,
          allocatedMinor: r.allocatedMinor,
          carriedInMinor: h.carriedInMinor,
          payableMinor: r.payableMinor,
          capReached: r.capReached,
          status: r.payableMinor === 0n ? 'NIL' : r.carryForward ? 'CARRIED_FORWARD' : 'PENDING',
        })
        .onConflictDoNothing();
    }

    const anyToRemit = alloc.results.some((r) => r.payableMinor > 0n && !r.carryForward);
    const status = alloc.fundingMinor > 0n ? 'PAYABLE' : anyToRemit ? 'PAYING' : 'SETTLED';
    const [updated] = await tx
      .update(schema.royaltyPeriods)
      .set({
        status,
        approvedBy: opts.approverId,
        approvedByAgentRun: opts.agentRunId ?? null,
        approvedAt: now,
        poolMinor: alloc.poolMinor,
        fundingMinor: alloc.fundingMinor,
        residualMinor: alloc.residualMinor,
        ...(status === 'SETTLED' ? { settledAt: now } : {}),
        ...(status === 'PAYING' ? { fundedAt: now, paymentReference: 'NO-NEW-FUNDS' } : {}),
        updatedAt: now,
      })
      .where(eq(schema.royaltyPeriods.id, period.id))
      .returning();
    return { period: updated, alloc };
  });

  const p = result.period;
  await audit({
    actorId: opts.approverId,
    action: 'royalty.period_approved',
    entityType: 'royalty_period',
    entityId: p.id,
    details: { basisMinor: String(p.basisMinor), poolMinor: String(result.alloc.poolMinor), fundingMinor: String(result.alloc.fundingMinor), agentRunId: opts.agentRunId ?? null },
  });
  if (p.status === 'PAYABLE') {
    await emit('royalty.payment_due', project.ownerId, L('Royalty payment due', 'Paiement de redevance dû', { es: 'Pago de regalías pendiente', pt: 'Pagamento de royalties devido', sw: 'Malipo ya mrabaha yanadaiwa', ar: 'دفعة إتاوات مستحقة' }), L(`Period ${p.index + 1} of ${project.title} is approved. Please pay ${money(p.fundingMinor!, p.currency)} to your investors by ${p.dueAt.toISOString().slice(0, 10)}.`, `La période ${p.index + 1} de ${project.title} est approuvée. Veuillez payer ${moneyFr(p.fundingMinor!, p.currency)} à vos investisseurs avant le ${p.dueAt.toISOString().slice(0, 10)}.`, { es: `El periodo ${p.index + 1} de ${project.title} está aprobado. Pague ${moneyIn(p.fundingMinor!, p.currency, 'es-ES')} a sus inversores antes del ${p.dueAt.toISOString().slice(0, 10)}.`, pt: `O período ${p.index + 1} de ${project.title} está aprovado. Pague ${moneyIn(p.fundingMinor!, p.currency, 'pt-PT')} aos seus investidores até ${p.dueAt.toISOString().slice(0, 10)}.`, sw: `Kipindi cha ${p.index + 1} cha ${project.title} kimeidhinishwa. Tafadhali lipa ${moneyIn(p.fundingMinor!, p.currency, 'sw-KE')} kwa wawekezaji wako kufikia ${p.dueAt.toISOString().slice(0, 10)}.`, ar: `تمت الموافقة على الفترة ${p.index + 1} من ${project.title}. يُرجى دفع ${moneyIn(p.fundingMinor!, p.currency, 'en-US')} لمستثمريك بحلول ${p.dueAt.toISOString().slice(0, 10)}.` }), '/dashboard/royalties');
  } else if (p.status === 'PAYING') {
    await remitPeriod(p.id);
  } else {
    await emit('royalty.period_settled', project.ownerId, L('Royalty period settled', 'Période de redevance réglée', { es: 'Periodo de regalías liquidado', pt: 'Período de royalties liquidado', sw: 'Kipindi cha mrabaha kimekamilika', ar: 'تمت تسوية فترة الإتاوات' }), L(`Period ${p.index + 1} of ${project.title} is approved with nothing to pay this time.`, `La période ${p.index + 1} de ${project.title} est approuvée, sans rien à payer cette fois.`, { es: `El periodo ${p.index + 1} de ${project.title} está aprobado y esta vez no hay nada que pagar.`, pt: `O período ${p.index + 1} de ${project.title} está aprovado, sem nada a pagar desta vez.`, sw: `Kipindi cha ${p.index + 1} cha ${project.title} kimeidhinishwa, na hakuna cha kulipa wakati huu.`, ar: `تمت الموافقة على الفترة ${p.index + 1} من ${project.title}، ولا يوجد ما يُدفع هذه المرة.` }), '/dashboard/royalties');
  }
  await checkCompletion(project.id);
  return p;
}

export async function disputePeriod(opts: { periodId: string; staffId: string; reason: string }) {
  const db = getDb();
  const { period, project } = await loadPeriod(opts.periodId);
  if (!['EVIDENCE_RECEIVED', 'RECONCILED'].includes(period.status)) throw new ApiError(409, 'Only a reported period that is not yet approved can be disputed.', 'NOT_DISPUTABLE');
  await db.update(schema.royaltyPeriods).set({ status: 'DISPUTED', disputeReason: opts.reason, updatedAt: new Date() }).where(eq(schema.royaltyPeriods.id, period.id));
  await emit('royalty.report_attention', project.ownerId, L('Royalty report needs attention', 'Votre déclaration de redevance demande une action', { es: 'Su informe de regalías requiere atención', pt: 'O seu relatório de royalties requer atenção', sw: 'Ripoti yako ya mrabaha inahitaji hatua', ar: 'يتطلب تقرير الإتاوات الخاص بك إجراءً منك' }), L(`Period ${period.index + 1} of ${project.title}: ${opts.reason} Please update your report and evidence.`, `Période ${period.index + 1} de ${project.title} : ${opts.reason} Veuillez mettre à jour votre déclaration et vos justificatifs.`, { es: `Periodo ${period.index + 1} de ${project.title}: ${opts.reason} Actualice su informe y sus justificantes.`, pt: `Período ${period.index + 1} de ${project.title}: ${opts.reason} Atualize o seu relatório e os comprovativos.`, sw: `Kipindi cha ${period.index + 1} cha ${project.title}: ${opts.reason} Tafadhali sasisha ripoti yako na ushahidi wake.`, ar: `الفترة ${period.index + 1} من ${project.title}: ${opts.reason} يُرجى تحديث تقريرك والمستندات الداعمة.` }), '/dashboard/royalties');
  await audit({ actorId: opts.staffId, action: 'royalty.period_disputed', entityType: 'royalty_period', entityId: period.id, details: { reason: opts.reason } });
}

/* -------------------------------------------------------------------------- */
/* Funding and remittance                                                      */
/* -------------------------------------------------------------------------- */

/** The founder's payment for a period arrived. Safe to call more than once. */
export async function confirmRoyaltyFunding(periodId: string, paymentReference: string) {
  const db = getDb();
  const [updated] = await db
    .update(schema.royaltyPeriods)
    .set({ status: 'PAYING', fundedAt: new Date(), paymentReference, updatedAt: new Date() })
    .where(and(eq(schema.royaltyPeriods.id, periodId), eq(schema.royaltyPeriods.status, 'PAYABLE')))
    .returning();
  if (!updated) {
    // The same payment seen again changes nothing; a second, different payment is money to give back.
    const [current] = await db.select().from(schema.royaltyPeriods).where(eq(schema.royaltyPeriods.id, periodId));
    if (current && current.paymentReference !== paymentReference && !String(current.paymentReference ?? '').startsWith('cs_')) {
      await audit({ action: 'royalty.duplicate_payment', entityType: 'royalty_period', entityId: periodId, details: { paymentReference, kept: current.paymentReference } });
      await emitToStaff(
        'payments.manual_refund_needed',
        L('Refund a duplicate royalty payment', 'Rembourser un paiement de redevance en double', { es: 'Reembolsar un pago de regalías duplicado', pt: 'Reembolsar um pagamento de royalties duplicado', sw: 'Rejesha malipo ya mrabaha yaliyorudiwa', ar: 'استرداد دفعة إتاوات مكررة' }),
        L(`A second payment (${paymentReference}) arrived for a royalty period that was already paid. Refund it to the founder.`, `Un second paiement (${paymentReference}) est arrivé pour une période de redevance déjà payée. Remboursez-le au fondateur.`),
        '/dashboard/admin/payouts',
        ['ADMIN', 'SUPER_ADMIN', 'ACCOUNTING_OPERATOR']
      );
    }
    return null;
  }
  await audit({ action: 'royalty.period_funded', entityType: 'royalty_period', entityId: periodId, details: { paymentReference, fundingMinor: String(updated.fundingMinor) } });
  await remitPeriod(periodId);
  return updated;
}

async function payEntitlement(entitlementId: string) {
  const db = getDb();
  const [row] = await db
    .select({ e: schema.royaltyEntitlements, investor: schema.users, title: schema.projects.title, period: schema.royaltyPeriods })
    .from(schema.royaltyEntitlements)
    .innerJoin(schema.users, eq(schema.royaltyEntitlements.investorId, schema.users.id))
    .innerJoin(schema.projects, eq(schema.royaltyEntitlements.projectId, schema.projects.id))
    .innerJoin(schema.royaltyPeriods, eq(schema.royaltyEntitlements.periodId, schema.royaltyPeriods.id))
    .where(eq(schema.royaltyEntitlements.id, entitlementId));
  if (!row || !['PENDING', 'WAITING_FOR_ACCOUNT', 'FAILED'].includes(row.e.status)) return;
  const { e, investor } = row;
  const set = (v: Partial<typeof schema.royaltyEntitlements.$inferInsert>) =>
    db.update(schema.royaltyEntitlements).set({ ...v, updatedAt: new Date() }).where(and(eq(schema.royaltyEntitlements.id, e.id), ne(schema.royaltyEntitlements.status, 'PAID')));

  if (simulated()) {
    await set({ status: 'PAID', transferReference: `SIMULATED-${e.id}`, paidAt: new Date(), error: null, attempts: e.attempts + 1 });
  } else if (!isStripeConfigured()) {
    await set({ status: 'FAILED', error: 'Payments are not configured.', attempts: e.attempts + 1 });
    return;
  } else if (!investor.stripeAccountId || investor.stripeConnectStatus !== 'COMPLETED') {
    if (e.status !== 'WAITING_FOR_ACCOUNT') {
      await set({ status: 'WAITING_FOR_ACCOUNT' });
      await emit('royalty.connect_bank', investor.id, L('Connect a bank account to receive payments', 'Connectez un compte bancaire pour recevoir vos paiements', { es: 'Conecte una cuenta bancaria para recibir pagos', pt: 'Ligue uma conta bancária para receber pagamentos', sw: 'Unganisha akaunti ya benki ili kupokea malipo', ar: 'اربط حسابًا مصرفيًا لتلقي المدفوعات' }), L(`You have ${money(e.payableMinor, e.currency)} from ${row.title} waiting. Connect your bank account to receive it.`, `${moneyFr(e.payableMinor, e.currency)} de ${row.title} vous attendent. Connectez votre compte bancaire pour les recevoir.`, { es: `Tiene ${moneyIn(e.payableMinor, e.currency, 'es-ES')} de ${row.title} pendientes de recibir. Conecte su cuenta bancaria para recibirlos.`, pt: `Tem ${moneyIn(e.payableMinor, e.currency, 'pt-PT')} de ${row.title} à sua espera. Ligue a sua conta bancária para os receber.`, sw: `Una ${moneyIn(e.payableMinor, e.currency, 'sw-KE')} kutoka ${row.title} zinazokusubiri. Unganisha akaunti yako ya benki ili kuzipokea.`, ar: `لديك ${moneyIn(e.payableMinor, e.currency, 'en-US')} من ${row.title} بانتظارك. اربط حسابك المصرفي لاستلامها.` }), '/dashboard/account?tab=payouts');
    }
    return;
  } else {
    try {
      // The idempotency key makes a retry of the same entitlement a no-op at Stripe.
      const transfer = await getStripe().transfers.create(
        { amount: Number(e.payableMinor), currency: e.currency.toLowerCase(), destination: investor.stripeAccountId, metadata: { royaltyEntitlementId: e.id, periodId: e.periodId } },
        { idempotencyKey: `royalty-${e.id}` }
      );
      await set({ status: 'PAID', transferReference: transfer.id, paidAt: new Date(), error: null, attempts: e.attempts + 1 });
    } catch (err) {
      await set({ status: 'FAILED', error: err instanceof Error ? err.message.slice(0, 500) : 'Transfer failed', attempts: e.attempts + 1 });
      await audit({ action: 'royalty.remittance_failed', entityType: 'royalty_entitlement', entityId: e.id, details: { error: String(err) } });
      return;
    }
  }
  await emit('royalty.payment_received', investor.id, L('Revenue-share payment received', 'Paiement de partage de revenus reçu', { es: 'Pago de reparto de ingresos recibido', pt: 'Pagamento de partilha de receitas recebido', sw: 'Malipo ya mgao wa mapato yamepokelewa', ar: 'تم استلام دفعة تقاسم الإيرادات' }), L(`You received ${money(e.payableMinor, e.currency)} from ${row.title} for period ${row.period.index + 1}.`, `Vous avez reçu ${moneyFr(e.payableMinor, e.currency)} de ${row.title} pour la période ${row.period.index + 1}.`, { es: `Ha recibido ${moneyIn(e.payableMinor, e.currency, 'es-ES')} de ${row.title} por el periodo ${row.period.index + 1}.`, pt: `Recebeu ${moneyIn(e.payableMinor, e.currency, 'pt-PT')} de ${row.title} pelo período ${row.period.index + 1}.`, sw: `Umepokea ${moneyIn(e.payableMinor, e.currency, 'sw-KE')} kutoka ${row.title} kwa kipindi cha ${row.period.index + 1}.`, ar: `تلقيت ${moneyIn(e.payableMinor, e.currency, 'en-US')} من ${row.title} عن الفترة ${row.period.index + 1}.` }), '/dashboard');
}

/** Pays every outstanding entitlement of a funded period, then settles it if all are done. */
export async function remitPeriod(periodId: string) {
  const db = getDb();
  const open = await db
    .select({ id: schema.royaltyEntitlements.id })
    .from(schema.royaltyEntitlements)
    .where(and(eq(schema.royaltyEntitlements.periodId, periodId), inArray(schema.royaltyEntitlements.status, ['PENDING', 'WAITING_FOR_ACCOUNT', 'FAILED'])));
  for (const { id } of open) await payEntitlement(id);
  const [{ remaining }] = await db
    .select({ remaining: sql<number>`count(*) filter (where ${schema.royaltyEntitlements.status} not in ('PAID','CARRIED_FORWARD','ROLLED_FORWARD','NIL'))::int` })
    .from(schema.royaltyEntitlements)
    .where(eq(schema.royaltyEntitlements.periodId, periodId));
  if (remaining === 0) {
    const [p] = await db
      .update(schema.royaltyPeriods)
      .set({ status: 'SETTLED', settledAt: new Date(), updatedAt: new Date() })
      .where(and(eq(schema.royaltyPeriods.id, periodId), eq(schema.royaltyPeriods.status, 'PAYING')))
      .returning();
    if (p) {
      await audit({ action: 'royalty.period_settled', entityType: 'royalty_period', entityId: p.id, details: {} });
      await checkCompletion(p.projectId);
    }
  }
}

/** Ends the contract when every holder reached the cap, or the final period has settled. */
async function checkCompletion(projectId: string) {
  const db = getDb();
  const [project] = await db.select().from(schema.projects).where(eq(schema.projects.id, projectId));
  if (!project || project.royaltyStatus !== 'ACTIVE') return;

  const holders = await royaltyHolders(projectId);
  const capH = project.royaltyRepaymentCap > 0 ? multipleToHundredths(project.royaltyRepaymentCap) : null;
  const allCapped = capH !== null && holders.length > 0 && holders.every((h) => h.receivedMinor >= (h.creditedMinor * capH) / 100n);
  const [finalSettled] = await db
    .select({ id: schema.royaltyPeriods.id })
    .from(schema.royaltyPeriods)
    .where(and(eq(schema.royaltyPeriods.projectId, projectId), eq(schema.royaltyPeriods.isFinal, true), eq(schema.royaltyPeriods.status, 'SETTLED')));
  if (!allCapped && !finalSettled) return;

  // Pay out any carried-forward balances before closing.
  const carried = await db
    .select({ id: schema.royaltyEntitlements.id })
    .from(schema.royaltyEntitlements)
    .where(and(eq(schema.royaltyEntitlements.projectId, projectId), eq(schema.royaltyEntitlements.status, 'CARRIED_FORWARD')));
  for (const { id } of carried) {
    await db.update(schema.royaltyEntitlements).set({ status: 'PENDING', updatedAt: new Date() }).where(eq(schema.royaltyEntitlements.id, id));
    await payEntitlement(id);
  }

  await db.update(schema.projects).set({ royaltyStatus: 'COMPLETED', updatedAt: new Date() }).where(eq(schema.projects.id, projectId));
  await db
    .update(schema.royaltyPeriods)
    .set({ status: 'NOT_REQUIRED', updatedAt: new Date() })
    .where(and(eq(schema.royaltyPeriods.projectId, projectId), inArray(schema.royaltyPeriods.status, ['OPEN', 'OVERDUE'])));
  for (const h of holders) {
    await emit('royalty.contract_complete', h.investorId, L('Revenue-share contract complete', 'Contrat de partage de revenus terminé', { es: 'Contrato de reparto de ingresos finalizado', pt: 'Contrato de partilha de receitas concluído', sw: 'Mkataba wa mgao wa mapato umekamilika', ar: 'اكتمل عقد تقاسم الإيرادات' }), L(`${project.title} has ${allCapped ? 'repaid every investor up to the agreed cap' : 'reached the end of its term'}. Your payment history stays in your portfolio.`, `${project.title} ${allCapped ? 'a remboursé chaque investisseur jusqu’au plafond convenu' : 'est arrivé au terme de son contrat'}. Votre historique de paiements reste dans votre portefeuille.`, { es: `${project.title} ${allCapped ? 'ha pagado a cada inversor hasta el tope acordado' : 'ha llegado al final de su plazo'}. Su historial de pagos sigue en su cartera.`, pt: `${project.title} ${allCapped ? 'pagou a cada investidor até ao limite acordado' : 'chegou ao fim do seu prazo'}. O seu histórico de pagamentos continua na sua carteira.`, sw: `${project.title} ${allCapped ? 'imemlipa kila mwekezaji hadi kiwango cha juu kilichokubaliwa' : 'imefikia mwisho wa muda wake'}. Historia yako ya malipo inabaki kwenye jalada lako la uwekezaji.`, ar: `${project.title}: ${allCapped ? 'تم السداد لكل مستثمر حتى الحد الأقصى المتفق عليه' : 'انتهت مدة العقد'}. يبقى سجل مدفوعاتك في محفظتك الاستثمارية.` }), '/dashboard');
  }
  await audit({ action: 'royalty.contract_completed', entityType: 'project', entityId: projectId, details: { reason: allCapped ? 'cap_reached' : 'term_ended' } });
}

/* -------------------------------------------------------------------------- */
/* Scheduled servicing (called from the cron endpoint)                         */
/* -------------------------------------------------------------------------- */

export async function runRoyalties(now = new Date()) {
  const db = getDb();
  const summary = { periodsCreated: 0, overdue: 0, unpaidReminders: 0, remittancesRetried: 0 };

  const active = await db.select().from(schema.projects).where(and(eq(schema.projects.type, 'Royalty'), eq(schema.projects.royaltyStatus, 'ACTIVE')));
  for (const p of active) summary.periodsCreated += await ensurePeriods(p, now);

  // No report by the due date: open an incident.
  const late = await db
    .update(schema.royaltyPeriods)
    .set({ status: 'OVERDUE', updatedAt: now })
    .where(and(eq(schema.royaltyPeriods.status, 'OPEN'), lt(schema.royaltyPeriods.dueAt, now)))
    .returning();
  for (const period of late) {
    const [p] = await db.select({ title: schema.projects.title, ownerId: schema.projects.ownerId }).from(schema.projects).where(eq(schema.projects.id, period.projectId));
    await emit('royalty.report_overdue', p.ownerId, L('Royalty report overdue', 'Déclaration de redevance en retard', { es: 'Informe de regalías atrasado', pt: 'Relatório de royalties em atraso', sw: 'Ripoti ya mrabaha imechelewa', ar: 'تأخر تقرير الإتاوات' }), L(`Period ${period.index + 1} of ${p.title} has not been reported. Please report it with evidence now.`, `La période ${period.index + 1} de ${p.title} n’a pas été déclarée. Veuillez la déclarer avec justificatifs dès maintenant.`, { es: `El periodo ${period.index + 1} de ${p.title} no se ha declarado. Declárelo ahora con justificantes.`, pt: `O período ${period.index + 1} de ${p.title} não foi declarado. Declare-o agora com comprovativos.`, sw: `Kipindi cha ${period.index + 1} cha ${p.title} hakijaripotiwa. Tafadhali kiripoti sasa pamoja na ushahidi.`, ar: `لم يتم الإبلاغ عن الفترة ${period.index + 1} من ${p.title}. يُرجى الإبلاغ عنها الآن مع المستندات الداعمة.` }), '/dashboard/royalties');
    await notifyStaff(L('Royalty report overdue', 'Déclaration de redevance en retard', { es: 'Informe de regalías atrasado', pt: 'Relatório de royalties em atraso', sw: 'Ripoti ya mrabaha imechelewa', ar: 'تأخر تقرير الإتاوات' }), L(`${p.title}: period ${period.index + 1} was due ${period.dueAt.toISOString().slice(0, 10)}.`, `${p.title} : la période ${period.index + 1} était due le ${period.dueAt.toISOString().slice(0, 10)}.`, { es: `${p.title}: el periodo ${period.index + 1} vencía el ${period.dueAt.toISOString().slice(0, 10)}.`, pt: `${p.title}: o período ${period.index + 1} vencia a ${period.dueAt.toISOString().slice(0, 10)}.`, sw: `${p.title}: kipindi cha ${period.index + 1} kilipaswa kuripotiwa kufikia ${period.dueAt.toISOString().slice(0, 10)}.`, ar: `${p.title}: كان موعد استحقاق الفترة ${period.index + 1} في ${period.dueAt.toISOString().slice(0, 10)}.` }), '/dashboard/admin/royalties');
    await audit({ action: 'royalty.incident.overdue_report', entityType: 'royalty_period', entityId: period.id, details: { dueAt: period.dueAt.toISOString() } });
    summary.overdue++;
  }

  // Approved but not paid by the due date.
  const unpaid = await db
    .update(schema.royaltyPeriods)
    .set({ overdueNotifiedAt: now, updatedAt: now })
    .where(and(eq(schema.royaltyPeriods.status, 'PAYABLE'), lt(schema.royaltyPeriods.dueAt, now), isNull(schema.royaltyPeriods.overdueNotifiedAt)))
    .returning();
  for (const period of unpaid) {
    const [p] = await db.select({ title: schema.projects.title, ownerId: schema.projects.ownerId }).from(schema.projects).where(eq(schema.projects.id, period.projectId));
    await emit('royalty.payment_overdue', p.ownerId, L('Royalty payment overdue', 'Paiement de redevance en retard', { es: 'Pago de regalías atrasado', pt: 'Pagamento de royalties em atraso', sw: 'Malipo ya mrabaha yamechelewa', ar: 'تأخر دفع الإتاوات' }), L(`Your payment of ${money(period.fundingMinor ?? 0n, period.currency)} for period ${period.index + 1} of ${p.title} is overdue.`, `Votre paiement de ${moneyFr(period.fundingMinor ?? 0n, period.currency)} pour la période ${period.index + 1} de ${p.title} est en retard.`, { es: `Su pago de ${moneyIn(period.fundingMinor ?? 0n, period.currency, 'es-ES')} por el periodo ${period.index + 1} de ${p.title} está atrasado.`, pt: `O seu pagamento de ${moneyIn(period.fundingMinor ?? 0n, period.currency, 'pt-PT')} pelo período ${period.index + 1} de ${p.title} está em atraso.`, sw: `Malipo yako ya ${moneyIn(period.fundingMinor ?? 0n, period.currency, 'sw-KE')} kwa kipindi cha ${period.index + 1} cha ${p.title} yamechelewa.`, ar: `تأخرت دفعتك البالغة ${moneyIn(period.fundingMinor ?? 0n, period.currency, 'en-US')} عن الفترة ${period.index + 1} من ${p.title}.` }), '/dashboard/royalties');
    await notifyStaff(L('Royalty payment overdue', 'Paiement de redevance en retard', { es: 'Pago de regalías atrasado', pt: 'Pagamento de royalties em atraso', sw: 'Malipo ya mrabaha yamechelewa', ar: 'تأخر دفع الإتاوات' }), L(`${p.title}: period ${period.index + 1} is approved but unpaid.`, `${p.title} : la période ${period.index + 1} est approuvée mais non payée.`, { es: `${p.title}: el periodo ${period.index + 1} está aprobado pero sin pagar.`, pt: `${p.title}: o período ${period.index + 1} está aprovado mas não foi pago.`, sw: `${p.title}: kipindi cha ${period.index + 1} kimeidhinishwa lakini hakijalipwa.`, ar: `${p.title}: تمت الموافقة على الفترة ${period.index + 1} لكنها لم تُدفع.` }), '/dashboard/admin/royalties');
    await audit({ action: 'royalty.incident.overdue_payment', entityType: 'royalty_period', entityId: period.id, details: {} });
    summary.unpaidReminders++;
  }

  // Retry remittances waiting for a bank account or after a failure.
  const paying = await db.select({ id: schema.royaltyPeriods.id }).from(schema.royaltyPeriods).where(eq(schema.royaltyPeriods.status, 'PAYING')).orderBy(asc(schema.royaltyPeriods.periodEnd)).limit(100);
  for (const { id } of paying) {
    await remitPeriod(id);
    summary.remittancesRetried++;
  }

  // Term ended with everything settled.
  for (const p of active) await checkCompletion(p.id);
  return summary;
}

/* -------------------------------------------------------------------------- */
/* Read models                                                                 */
/* -------------------------------------------------------------------------- */

const s = (v: bigint | null | undefined) => (v === null || v === undefined ? null : v.toString());

export function periodView(p: Period) {
  return {
    id: p.id,
    index: p.index,
    periodStart: p.periodStart.toISOString(),
    periodEnd: p.periodEnd.toISOString(),
    dueAt: p.dueAt.toISOString(),
    isFinal: p.isFinal,
    status: p.status,
    currency: p.currency,
    basis: p.basis,
    ratePct: p.rateBps / 100,
    grossReceiptsMinor: s(p.grossReceiptsMinor),
    deductionsMinor: s(p.deductionsMinor),
    basisMinor: s(p.basisMinor),
    poolMinor: s(p.poolMinor),
    fundingMinor: s(p.fundingMinor),
    residualMinor: s(p.residualMinor),
    evidence: p.evidence,
    note: p.note,
    reconciliation: p.reconciliation,
    approvedAt: p.approvedAt?.toISOString() ?? null,
    approvedByAgent: !!p.approvedByAgentRun,
    fundedAt: p.fundedAt?.toISOString() ?? null,
    settledAt: p.settledAt?.toISOString() ?? null,
    disputeReason: p.disputeReason,
  };
}

/** Everything an investor needs about their revenue-share holdings. */
export async function investorRoyaltySummary(investorId: string) {
  const db = getDb();
  const rows = await db
    .select({ e: schema.royaltyEntitlements, period: schema.royaltyPeriods, title: schema.projects.title, slug: schema.projects.slug, cap: schema.projects.royaltyRepaymentCap, status: schema.projects.royaltyStatus })
    .from(schema.royaltyEntitlements)
    .innerJoin(schema.royaltyPeriods, eq(schema.royaltyEntitlements.periodId, schema.royaltyPeriods.id))
    .innerJoin(schema.projects, eq(schema.royaltyEntitlements.projectId, schema.projects.id))
    .where(eq(schema.royaltyEntitlements.investorId, investorId))
    .orderBy(asc(schema.royaltyPeriods.periodEnd));

  const byProject = new Map<string, { projectId: string; title: string; slug: string; contractStatus: string; currency: string; creditedMinor: bigint; capMinor: bigint | null; paidMinor: bigint; pendingMinor: bigint; carriedMinor: bigint; payments: { period: number; periodEnd: string; amountMinor: string; status: string; paidAt: string | null }[] }>();
  for (const r of rows) {
    const k = r.e.projectId;
    const cur = byProject.get(k) ?? {
      projectId: k, title: r.title, slug: r.slug, contractStatus: r.status, currency: r.e.currency, creditedMinor: r.e.creditedMinor,
      capMinor: r.cap > 0 ? (r.e.creditedMinor * multipleToHundredths(r.cap)) / 100n : null, paidMinor: 0n, pendingMinor: 0n, carriedMinor: 0n, payments: [],
    };
    if (r.e.status === 'PAID') cur.paidMinor += r.e.payableMinor;
    else if (r.e.status === 'CARRIED_FORWARD') cur.carriedMinor += r.e.payableMinor;
    else if (['PENDING', 'WAITING_FOR_ACCOUNT', 'FAILED'].includes(r.e.status)) cur.pendingMinor += r.e.payableMinor;
    cur.payments.push({ period: r.period.index + 1, periodEnd: r.period.periodEnd.toISOString(), amountMinor: r.e.payableMinor.toString(), status: r.e.status, paidAt: r.e.paidAt?.toISOString() ?? null });
    byProject.set(k, cur);
  }
  return [...byProject.values()].map((p) => ({
    ...p,
    creditedMinor: p.creditedMinor.toString(),
    capMinor: p.capMinor?.toString() ?? null,
    paidMinor: p.paidMinor.toString(),
    pendingMinor: p.pendingMinor.toString(),
    carriedMinor: p.carriedMinor.toString(),
  }));
}

export { DONE_ENTITLEMENT };
