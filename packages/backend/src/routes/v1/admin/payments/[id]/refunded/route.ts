import { z } from 'zod';
import { and, eq } from 'drizzle-orm';
import { getDb, schema } from '@3jn/backend/db';
import { route, json, readJson, ApiError } from '@3jn/backend/http';
import { requireRole } from '@3jn/backend/auth';
import { audit } from '@3jn/backend/audit';
import { emit, L } from '@3jn/backend/comms';

type Ctx = { params: Promise<{ id: string }> };
const body = z.object({ reference: z.string().trim().min(3, 'Enter the mobile-money transaction reference of the refund.').max(120) });

/** Records that staff refunded a mobile-money payment by hand, and tells the investor. */
export const POST = route<Ctx>(async (req, { params }) => {
  const staff = await requireRole('ADMIN', 'SUPER_ADMIN', 'ACCOUNTING_OPERATOR');
  const { id } = await params;
  const { reference } = await readJson(req, body);
  const db = getDb();
  const pp = schema.providerPayments;
  const [row] = await db
    .update(pp)
    .set({ status: 'REFUNDED', refundReference: reference, updatedAt: new Date() })
    .where(and(eq(pp.id, id), eq(pp.status, 'REFUND_MANUAL')))
    .returning();
  if (!row) throw new ApiError(404, 'No manual refund is waiting for this payment.');
  if (row.kind === 'investment') {
    const [inv] = await db.update(schema.investments).set({ status: 'REFUNDED', updatedAt: new Date() }).where(eq(schema.investments.id, row.refId)).returning();
    if (inv) {
      const [p] = await db.select({ title: schema.projects.title }).from(schema.projects).where(eq(schema.projects.id, inv.projectId));
      const total = inv.amount + inv.processingFee;
      await emit(
        'investment.refunded',
        inv.investorId,
        L('Investment refunded', 'Investissement remboursé', { es: 'Inversión reembolsada', pt: 'Investimento reembolsado', sw: 'Uwekezaji umerejeshwa', ar: 'تم استرداد الاستثمار' }),
        L(
          `${p?.title ?? 'The raise'} did not reach its minimum, so your $${total.toLocaleString('en-US')} payment (including fees) has been refunded in full to your mobile-money account (reference ${reference}).`,
          `${p?.title ?? 'La levée'} n’a pas atteint son minimum : votre paiement de ${total.toLocaleString('fr-FR')} $ (frais compris) a été intégralement remboursé sur votre compte mobile money (référence ${reference}).`, { es: `${p?.title ?? 'La ronda de financiación'} no alcanzó su mínimo, por lo que su pago de ${total.toLocaleString('es-ES')} $ (comisiones incluidas) se ha reembolsado íntegramente en su cuenta de dinero móvil (referencia ${reference}).`, pt: `${p?.title ?? 'A angariação'} não atingiu o seu mínimo, pelo que o seu pagamento de ${total.toLocaleString('pt-PT')} $ (taxas incluídas) foi reembolsado na totalidade na sua conta de dinheiro móvel (referência ${reference}).`, sw: `Kiwango cha chini cha ${p?.title ?? 'uchangishaji'} hakikufikiwa, kwa hivyo malipo yako ya $${total.toLocaleString('sw-KE')} (pamoja na ada) yamerejeshwa kikamilifu kwenye akaunti yako ya pesa kwa simu (kumbukumbu ${reference}).`, ar: `لم يبلغ ${p?.title ?? 'حملة جمع التمويل'} حده الأدنى، لذا تم رد دفعتك البالغة $${total.toLocaleString('en-US')} (شاملة الرسوم) بالكامل إلى حساب محفظة الهاتف المحمول (المرجع ${reference}).` }
        ),
        '/dashboard/portfolio'
      );
    }
  }
  await audit({ actorId: staff.id, action: 'payment.manual_refund', entityType: 'provider_payment', entityId: row.id, details: { reference, provider: row.provider, intentId: row.intentId } });
  return json({ ok: true });
});
