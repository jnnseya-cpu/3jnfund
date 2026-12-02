import { z } from 'zod';
import { route, json, readJson } from '@3jn/backend/http';
import { requireRole } from '@3jn/backend/auth';
import { adjustAcu } from '@3jn/backend/wallet';
import { audit } from '@3jn/backend/audit';
import { emit, L } from '@3jn/backend/comms';

const body = z.object({
  userId: z.string().uuid(),
  amount_acu: z.coerce.number().int().min(1).max(1_000_000),
  reason: z.string().trim().min(3, 'Give a reason for the grant.').max(500),
});

export const POST = route(async (req) => {
  const admin = await requireRole('ADMIN');
  const input = await readJson(req, body);
  const entry = await adjustAcu({ userId: input.userId, amount: input.amount_acu, type: 'ADMIN_CREDIT', note: input.reason, createdBy: admin.id });
  await emit('wallet.credits_added', input.userId, L('AI credits added', 'Crédits IA ajoutés', { es: 'Créditos de IA añadidos', pt: 'Créditos de IA adicionados', sw: 'Krediti za AI zimeongezwa', ar: 'تمت إضافة أرصدة الذكاء الاصطناعي' }), L(`${input.amount_acu.toLocaleString('en-US')} credits were added to your wallet.`, `${input.amount_acu.toLocaleString('fr-FR')} crédits ont été ajoutés à votre portefeuille.`, { es: `Se han añadido ${input.amount_acu.toLocaleString('es-ES')} créditos a su monedero.`, pt: `Foram adicionados ${input.amount_acu.toLocaleString('pt-PT')} créditos à sua carteira.`, sw: `Krediti ${input.amount_acu.toLocaleString('sw-KE')} zimeongezwa kwenye pochi yako.`, ar: `تمت إضافة ${input.amount_acu.toLocaleString('en-US')} رصيدًا إلى محفظتك.` }), '/dashboard/wallet');
  await audit({ actorId: admin.id, action: 'acu.granted', entityType: 'user', entityId: input.userId, details: input });
  return json({ ok: true, balanceAfter: entry.balanceAfter });
});
