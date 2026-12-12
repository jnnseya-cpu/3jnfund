import 'server-only';
import { paymentsSimulated } from './payments';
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

const simulated = () => paymentsSimulated();

/** Tries one founder payout now (staff can trigger it; the daily job does the same). Signature and document checks still apply. */
export async function attemptPayout(payoutId: string) {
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
        await emit('payout.waiting_for_documents', owner.id, L('Documents needed before your payout', 'Documents requis avant votre versement', { es: 'Se necesitan documentos antes de su pago', pt: 'Documentos necessários antes da sua transferência', sw: 'Nyaraka zinahitajika kabla ya malipo yako', ar: 'مطلوب مستندات قبل تحويل أموالك' }), L(`${row.title} was funded. We still need: ${blockers.documents.join(', ')}.`, `${row.title} est financé. Il nous manque encore : ${blockers.documents.join(', ')}.`, { es: `${row.title} fue financiado. Aún necesitamos: ${blockers.documents.join(', ')}.`, pt: `${row.title} foi financiado. Ainda precisamos de: ${blockers.documents.join(', ')}.`, sw: `${row.title} imefadhiliwa. Bado tunahitaji: ${blockers.documents.join(', ')}.`, ar: `تم تمويل ${row.title}. ما زلنا بحاجة إلى: ${blockers.documents.join(', ')}.` }), '/dashboard/documents');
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
      await emit('payout.connect_account', owner.id, L('Connect your payout account', 'Connectez votre compte de versement', { es: 'Conecte su cuenta de cobro', pt: 'Ligue a sua conta de recebimento', sw: 'Unganisha akaunti yako ya kupokea malipo', ar: 'اربط حساب استلام الأموال' }), L(`${row.title} was funded. Connect your bank account to receive your funds.`, `${row.title} est financé. Connectez votre compte bancaire pour recevoir vos fonds.`, { es: `${row.title} fue financiado. Conecte su cuenta bancaria para recibir sus fondos.`, pt: `${row.title} foi financiado. Ligue a sua conta bancária para receber os seus fundos.`, sw: `${row.title} imefadhiliwa. Unganisha akaunti yako ya benki ili kupokea fedha zako.`, ar: `تم تمويل ${row.title}. اربط حسابك المصرفي لاستلام أموالك.` }), '/dashboard/account?tab=payouts');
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
  await emit('payout.sent', owner.id, L('Funds sent', 'Fonds envoyés', { es: 'Fondos enviados', pt: 'Fundos enviados', sw: 'Fedha zimetumwa', ar: 'تم إرسال الأموال' }), L(`Your payout for ${row.title} is on its way to your bank account.`, `Votre versement pour ${row.title} est en route vers votre compte bancaire.`, { es: `Los fondos de ${row.title} están en camino a su cuenta bancaria.`, pt: `A transferência de ${row.title} está a caminho da sua conta bancária.`, sw: `Malipo yako ya ${row.title} yako njiani kwenda kwenye akaunti yako ya benki.`, ar: `أموالك من ${row.title} في طريقها إلى حسابك المصرفي.` }), '/dashboard');
  await audit({ action: 'payout.paid', entityType: 'payout', entityId: payout.id, details: { net: payout.netAmount, fee: payout.successFee } });
}

/** Refunds one paid investment: `failed` when the raise missed its minimum, `withdrawn` when the raise was withdrawn (by its founder or by 3JN Fund). */
export async function refundInvestment(inv: typeof schema.investments.$inferSelect, title: string, reason: 'failed' | 'withdrawn' | 'full' = 'failed') {
  const db = getDb();
  const total = inv.amount + inv.processingFee;
  const ref = inv.paymentReference ?? '';
  const [providerName, intentId] = ref.split(':');
  if (isMobileProvider(providerName) && intentId) {
    // Mobile money: BitriPay refunds the payer; KODA payments are refunded by a person.
    const pp = schema.providerPayments;
    const [row] = await db.select().from(pp).where(and(eq(pp.provider, providerName), eq(pp.intentId, intentId)));
    if (!row) throw new Error(`No mobile-money payment for investment ${inv.id}`);
    // The investment and the 2% are refunded; the provider's fee is not (the provider keeps it).
    const r = await refundMobile(providerName, intentId, row.id, reason === 'withdrawn' ? `${title} was withdrawn` : reason === 'full' ? `${title} was already fully funded` : `${title} did not reach its minimum`, inv.providerFeeMinor ? Math.round(total * 100) : undefined);
    if (!r.automatic) {
      await db.update(pp).set({ status: 'REFUND_MANUAL', updatedAt: new Date() }).where(eq(pp.id, row.id));
      // HELD: money to be returned by hand; staff mark it refunded (and the investor is told) once done.
      await db.update(schema.investments).set({ status: 'HELD', updatedAt: new Date() }).where(eq(schema.investments.id, inv.id));
      await emitToStaff(
        'payments.manual_refund_needed',
        L('Refund an investor by mobile money', 'Rembourser un investisseur par mobile money', { es: 'Reembolsar a un inversor por dinero móvil', pt: 'Reembolsar um investidor por dinheiro móvel', sw: 'Rejeshea mwekezaji pesa kupitia pesa kwa simu', ar: 'استرداد أموال مستثمر عبر محفظة الهاتف المحمول' }),
        L(
          `${title} did not reach its minimum. Refund $${total.toLocaleString('en-US')} to the investor's mobile-money account (KODA payment ${intentId}), then mark it refunded.`,
          `${title} n’a pas atteint son minimum. Remboursez ${total.toLocaleString('fr-FR')} $ sur le compte mobile money de l’investisseur (paiement KODA ${intentId}), puis marquez-le comme remboursé.`, { es: `${title} no alcanzó su mínimo. Reembolse ${total.toLocaleString('es-ES')} $ en la cuenta de dinero móvil del inversor (pago KODA ${intentId}) y después márquelo como reembolsado.`, pt: `${title} não atingiu o seu mínimo. Reembolse ${total.toLocaleString('pt-PT')} $ na conta de dinheiro móvel do investidor (pagamento KODA ${intentId}) e depois marque-o como reembolsado.`, sw: `Kiwango cha chini cha ${title} hakikufikiwa. Rejesha $${total.toLocaleString('sw-KE')} kwenye akaunti ya pesa kwa simu ya mwekezaji (malipo ya KODA ${intentId}), kisha uweke alama kuwa imerejeshwa.`, ar: `لم يبلغ ${title} حده الأدنى. أعِد مبلغ $${total.toLocaleString('en-US')} إلى حساب محفظة الهاتف المحمول الخاص بالمستثمر (دفعة KODA ${intentId})، ثم ضع علامة على أنه تم استرداده.` }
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
    // The investment and the 2% are refunded; Stripe does not return its own fee, so the card fee is not refunded.
    await getStripe().refunds.create({ payment_intent: paymentIntent, ...(inv.providerFeeMinor ? { amount: Math.round(total * 100) } : {}), metadata: { investmentId: inv.id } }, { idempotencyKey: `refund-${inv.id}` });
  }
  await db.update(schema.investments).set({ status: 'REFUNDED', updatedAt: new Date() }).where(eq(schema.investments.id, inv.id));
  if (reason === 'full') {
    await emit('investment.refunded', inv.investorId, L('Investment refunded', 'Investissement remboursé', { es: 'Inversión reembolsada', pt: 'Investimento reembolsado', sw: 'Uwekezaji umerejeshwa', ar: 'تم استرداد الاستثمار' }), L(`${title} was already fully funded when your payment arrived, so your investment and the 2% processing fee (${total.toLocaleString('en-GB')}) have been refunded. The card or mobile-money provider's fee is not refundable.`, `${title} était déjà entièrement financé à l’arrivée de votre paiement : votre investissement et les frais de traitement de 2 % (${total.toLocaleString('fr-FR')}) vous ont été remboursés. Les frais du prestataire de carte ou de mobile money ne sont pas remboursables.`, { es: `${title} ya estaba totalmente financiado cuando llegó su pago, por lo que se le han reembolsado su inversión y la comisión de procesamiento del 2 % (${total.toLocaleString('es-ES')}). La comisión del proveedor de tarjeta o dinero móvil no es reembolsable.`, pt: `${title} já estava totalmente financiado quando o seu pagamento chegou, pelo que o seu investimento e a taxa de processamento de 2% (${total.toLocaleString('pt-PT')}) foram reembolsados. A taxa do fornecedor do cartão ou do dinheiro móvel não é reembolsável.`, sw: `${title} kilikuwa kimefadhiliwa kikamilifu malipo yako yalipofika, kwa hivyo uwekezaji wako na ada ya uchakataji ya 2% (${total.toLocaleString('sw-KE')}) vimerejeshwa. Ada ya mtoa huduma wa kadi au pesa kwa simu hairejeshwi.`, ar: `كان ${title} ممولًا بالكامل عند وصول دفعتك، لذا تم رد استثمارك ورسوم المعالجة البالغة 2% (${total.toLocaleString('en-US')}). رسوم مزوّد البطاقة أو محفظة الهاتف المحمول غير قابلة للاسترداد.` }), '/dashboard/portfolio');
    return;
  }
  if (reason === 'withdrawn') {
    await emit('investment.refunded', inv.investorId, L('Investment refunded', 'Investissement remboursé', { es: 'Inversión reembolsada', pt: 'Investimento reembolsado', sw: 'Uwekezaji umerejeshwa', ar: 'تم استرداد الاستثمار' }), L(`${title} was withdrawn, so your investment and the 2% processing fee (${total.toLocaleString('en-GB')}) have been refunded. The card or mobile-money provider's fee is not refundable.`, `${title} a été retiré : votre investissement et les frais de traitement de 2 % (${total.toLocaleString('fr-FR')}) vous ont été remboursés. Les frais du prestataire de carte ou de mobile money ne sont pas remboursables.`, { es: `${title} fue retirado, por lo que se le han reembolsado su inversión y la comisión de procesamiento del 2 % (${total.toLocaleString('es-ES')}). La comisión del proveedor de tarjeta o dinero móvil no es reembolsable.`, pt: `${title} foi retirado, pelo que o seu investimento e a taxa de processamento de 2% (${total.toLocaleString('pt-PT')}) foram reembolsados. A taxa do fornecedor do cartão ou do dinheiro móvel não é reembolsável.`, sw: `${title} kimeondolewa, kwa hivyo uwekezaji wako na ada ya uchakataji ya 2% (${total.toLocaleString('sw-KE')}) vimerejeshwa. Ada ya mtoa huduma wa kadi au pesa kwa simu hairejeshwi.`, ar: `تم سحب ${title}، لذا تم رد استثمارك ورسوم المعالجة البالغة 2% (${total.toLocaleString('en-US')}). رسوم مزوّد البطاقة أو محفظة الهاتف المحمول غير قابلة للاسترداد.` }), '/dashboard/portfolio');
    return;
  }
  await emit('investment.refunded', inv.investorId, L('Investment refunded', 'Investissement remboursé', { es: 'Inversión reembolsada', pt: 'Investimento reembolsado', sw: 'Uwekezaji umerejeshwa', ar: 'تم استرداد الاستثمار' }), L(`${title} did not reach its minimum, so your investment and the 2% processing fee (${total.toLocaleString('en-GB')}) have been refunded. The card or mobile-money provider's fee is not refundable.`, `${title} n’a pas atteint son minimum : votre investissement et les frais de traitement de 2 % (${total.toLocaleString('fr-FR')}) vous ont été remboursés. Les frais du prestataire de carte ou de mobile money ne sont pas remboursables.`, { es: `${title} no alcanzó su mínimo, por lo que se le han reembolsado su inversión y la comisión de procesamiento del 2 % (${total.toLocaleString('es-ES')}). La comisión del proveedor de tarjeta o dinero móvil no es reembolsable.`, pt: `${title} não atingiu o seu mínimo, pelo que o seu investimento e a taxa de processamento de 2% (${total.toLocaleString('pt-PT')}) foram reembolsados. A taxa do fornecedor do cartão ou do dinheiro móvel não é reembolsável.`, sw: `Kiwango cha chini cha ${title} hakikufikiwa, kwa hivyo uwekezaji wako na ada ya uchakataji ya 2% (${total.toLocaleString('sw-KE')}) vimerejeshwa. Ada ya mtoa huduma wa kadi au pesa kwa simu hairejeshwi.`, ar: `لم يبلغ ${title} حده الأدنى، لذا تم رد استثمارك ورسوم المعالجة البالغة 2% (${total.toLocaleString('en-US')}). رسوم مزوّد البطاقة أو محفظة الهاتف المحمول غير قابلة للاسترداد.` }), '/dashboard/portfolio');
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
      await emit('raise.succeeded', project.ownerId, L('Your raise succeeded', 'Votre levée a réussi', { es: 'Su ronda de financiación tuvo éxito', pt: 'A sua angariação foi bem-sucedida', sw: 'Uchangishaji wako umefanikiwa', ar: 'نجحت حملة جمع التمويل الخاصة بك' }), L(`${project.title} raised ${project.raisedAmount.toLocaleString('en-GB')} ${project.currency}. We are sending you ${split.net.toLocaleString('en-GB')} ${project.currency} after the ${split.successFee.toLocaleString('en-GB')} success fee.`, `${project.title} a levé ${project.raisedAmount.toLocaleString('fr-FR')} ${project.currency}. Nous vous verserons ${split.net.toLocaleString('fr-FR')} ${project.currency} après la commission de succès de ${split.successFee.toLocaleString('fr-FR')}.`, { es: `${project.title} recaudó ${project.raisedAmount.toLocaleString('es-ES')} ${project.currency}. Le enviaremos ${split.net.toLocaleString('es-ES')} ${project.currency} tras descontar la comisión de éxito de ${split.successFee.toLocaleString('es-ES')}.`, pt: `${project.title} angariou ${project.raisedAmount.toLocaleString('pt-PT')} ${project.currency}. Vamos transferir-lhe ${split.net.toLocaleString('pt-PT')} ${project.currency} após a comissão de sucesso de ${split.successFee.toLocaleString('pt-PT')}.`, sw: `${project.title} imechangisha ${project.raisedAmount.toLocaleString('sw-KE')} ${project.currency}. Tunakutumia ${split.net.toLocaleString('sw-KE')} ${project.currency} baada ya ada ya mafanikio ya ${split.successFee.toLocaleString('sw-KE')}.`, ar: `جمع ${project.title} مبلغ ${project.raisedAmount.toLocaleString('en-US')} ${project.currency}. سنرسل إليك ${split.net.toLocaleString('en-US')} ${project.currency} بعد خصم رسوم النجاح البالغة ${split.successFee.toLocaleString('en-US')}.` }), '/dashboard');
      await audit({ action: 'raise.succeeded', entityType: 'project', entityId: project.id, details: { ...split } });
      // What comes next: Niche Finder turns the funded plan into action; the raise carries over from the dashboard.
      await emit(
        'raise.next_steps',
        project.ownerId,
        L('Turn your raise into results', 'Transformez votre levée en résultats', { es: 'Convierta su ronda en resultados', pt: 'Transforme a sua angariação em resultados', sw: 'Geuza uchangishaji wako kuwa matokeo', ar: 'حوّل حملتك إلى نتائج' }),
        L(
          `Congratulations: ${project.title} reached its goal. You can now use Niche Finder (nichefinderhq.com) for what comes next: go-to-market, setting up and running your business, pricing and your first 100 customers. Open a Niche Finder account (its tools use Niche Finder credits), then connect this raise from your dashboard or from Niche Finder.`,
          `Félicitations : ${project.title} a atteint son objectif. Vous pouvez désormais utiliser Niche Finder (nichefinderhq.com) pour la suite : mise sur le marché, création et gestion de votre entreprise, prix et vos 100 premiers clients. Ouvrez un compte Niche Finder (ses outils utilisent les crédits Niche Finder), puis connectez cette levée depuis votre tableau de bord ou depuis Niche Finder.`,
          {
            es: `Enhorabuena: ${project.title} alcanzó su meta. Ya puede usar Niche Finder (nichefinderhq.com) para lo que sigue: salida al mercado, creación y gestión de su empresa, precios y sus primeros 100 clientes. Abra una cuenta en Niche Finder (sus herramientas usan créditos de Niche Finder) y conecte esta ronda desde su panel o desde Niche Finder.`,
            pt: `Parabéns: ${project.title} atingiu a meta. Já pode usar o Niche Finder (nichefinderhq.com) para o que vem a seguir: entrada no mercado, criação e gestão da sua empresa, preços e os primeiros 100 clientes. Abra uma conta no Niche Finder (as ferramentas usam créditos do Niche Finder) e ligue esta angariação a partir do seu painel ou do Niche Finder.`,
            sw: `Hongera: ${project.title} imefikia lengo lake. Sasa unaweza kutumia Niche Finder (nichefinderhq.com) kwa hatua zinazofuata: kuingia sokoni, kuanzisha na kuendesha biashara yako, bei na wateja wako 100 wa kwanza. Fungua akaunti ya Niche Finder (zana zake hutumia krediti za Niche Finder), kisha unganisha uchangishaji huu kutoka kwenye dashibodi yako au kutoka Niche Finder.`,
            ar: `تهانينا: بلغ ${project.title} هدفه. يمكنك الآن استخدام Niche Finder (nichefinderhq.com) لما يلي: دخول السوق، وتأسيس نشاطك وإدارته، والتسعير، وأول 100 عميل. افتح حسابًا في Niche Finder (تستخدم أدواته أرصدة Niche Finder)، ثم اربط هذه الحملة من لوحة التحكم أو من Niche Finder.`,
          }
        ),
        '/dashboard'
      );
    } else {
      await db.update(p).set({ status: 'CLOSED', outcome: 'FAILED', closedAt: now, updatedAt: now }).where(eq(p.id, project.id));
      summary.closedFailed++;
      await emit('raise.failed', project.ownerId, L('Your raise has closed', 'Votre levée est clôturée', { es: 'Su ronda de financiación se ha cerrado', pt: 'A sua angariação foi encerrada', sw: 'Uchangishaji wako umefungwa', ar: 'أُغلقت حملة جمع التمويل الخاصة بك' }), L(`${project.title} did not reach its minimum, so all investors are being refunded. You can relaunch with new terms.`, `${project.title} n’a pas atteint son minimum : tous les investisseurs sont remboursés. Vous pouvez relancer avec de nouvelles conditions.`, { es: `${project.title} no alcanzó su mínimo, así que se reembolsará a todos los inversores. Puede relanzarla con nuevas condiciones.`, pt: `${project.title} não atingiu o seu mínimo, por isso todos os investidores estão a ser reembolsados. Pode relançar com novas condições.`, sw: `Kiwango cha chini cha ${project.title} hakikufikiwa, kwa hivyo wawekezaji wote wanarejeshewa pesa zao. Unaweza kuzindua upya kwa masharti mapya.`, ar: `لم يبلغ ${project.title} حده الأدنى، لذا تتم إعادة الأموال إلى جميع المستثمرين. يمكنك إعادة الإطلاق بشروط جديدة.` }), '/dashboard');
      await audit({ action: 'raise.failed', entityType: 'project', entityId: project.id, details: { raised: project.raisedAmount } });
    }
  }

  // Refunds for failed raises (retried until every payment is refunded).
  const toRefund = await db
    .select({ inv: schema.investments, title: p.title, withdrawnAt: p.withdrawnAt })
    .from(schema.investments)
    .innerJoin(p, eq(schema.investments.projectId, p.id))
    .where(and(eq(p.outcome, 'FAILED'), eq(schema.investments.status, 'PAID')))
    .limit(200);
  for (const { inv, title, withdrawnAt } of toRefund) {
    try {
      await refundInvestment(inv, title, withdrawnAt ? 'withdrawn' : 'failed');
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
