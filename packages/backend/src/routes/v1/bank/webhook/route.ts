import { eq } from 'drizzle-orm';
import { getDb, schema } from '@3jn/backend/db';
import { route, json, ApiError } from '@3jn/backend/http';
import { emit, L } from '@3jn/backend/comms';
import { verifyPlaidWebhook } from '@3jn/backend/plaid';
import { requirePlaid } from '@3jn/backend/bank';

export const dynamic = 'force-dynamic';

const LOGIN_REQUIRED = new Set(['ITEM_LOGIN_REQUIRED', 'PENDING_EXPIRATION', 'PENDING_DISCONNECT']);

/** Plaid's notices about linked banks. Only requests signed by Plaid are accepted. */
export const POST = route(async (req) => {
  requirePlaid();
  const raw = await req.text();
  if (!(await verifyPlaidWebhook(req.headers.get('plaid-verification'), raw))) throw new ApiError(401, 'Invalid signature.');
  let event: { webhook_type?: string; webhook_code?: string; item_id?: string; error?: { error_code?: string } | null };
  try {
    event = JSON.parse(raw);
  } catch {
    throw new ApiError(400, 'Invalid body.');
  }
  if (event.webhook_type !== 'ITEM' || !event.item_id) return json({ ok: true, ignored: true });

  const code = event.webhook_code === 'ERROR' ? event.error?.error_code ?? 'ERROR' : event.webhook_code ?? '';
  const status = code === 'USER_PERMISSION_REVOKED' ? 'REVOKED' : LOGIN_REQUIRED.has(code) ? 'LOGIN_REQUIRED' : code === 'LOGIN_REPAIRED' ? 'ACTIVE' : null;
  const db = getDb();
  const [link] = await db.select().from(schema.bankLinks).where(eq(schema.bankLinks.itemId, event.item_id));
  if (!link) return json({ ok: true, ignored: true });
  await db.update(schema.bankLinks).set({ lastEvent: code.slice(0, 80), ...(status ? { status } : {}), updatedAt: new Date() }).where(eq(schema.bankLinks.id, link.id));
  if (status === 'LOGIN_REQUIRED' && link.status !== 'LOGIN_REQUIRED') {
    await emit('bank.reconnect_needed', link.userId, L('Reconnect your bank', 'Reconnectez votre banque', { es: 'Vuelva a conectar su banco', pt: 'Volte a ligar o seu banco', sw: 'Unganisha benki yako tena', ar: 'أعد ربط مصرفك' }), L(`Your link to ${link.institutionName ?? 'your bank'} needs you to sign in again.`, `Votre lien avec ${link.institutionName ?? 'votre banque'} nécessite une nouvelle connexion.`, { es: `Su conexión con ${link.institutionName ?? 'su banco'} requiere que vuelva a iniciar sesión.`, pt: `A sua ligação com ${link.institutionName ?? 'o seu banco'} requer que inicie sessão novamente.`, sw: `Muunganisho wako na ${link.institutionName ?? 'benki yako'} unahitaji uingie tena.`, ar: `يتطلب ربطك مع ${link.institutionName ?? 'مصرفك'} تسجيل الدخول مجددًا.` }), '/dashboard/account');
  } else if (status === 'REVOKED' && link.status !== 'REVOKED') {
    await emit('bank.access_revoked', link.userId, L('Bank link removed', 'Lien bancaire supprimé', { es: 'Conexión bancaria eliminada', pt: 'Ligação bancária removida', sw: 'Muunganisho wa benki umeondolewa', ar: 'تمت إزالة الربط المصرفي' }), L(`Access to ${link.institutionName ?? 'your bank'} was withdrawn at your bank.`, `L’accès à ${link.institutionName ?? 'votre banque'} a été retiré depuis votre banque.`, { es: `El acceso a ${link.institutionName ?? 'su banco'} se retiró desde su banco.`, pt: `O acesso a ${link.institutionName ?? 'o seu banco'} foi retirado no seu banco.`, sw: `Ruhusa ya kufikia ${link.institutionName ?? 'benki yako'} imeondolewa kupitia benki yako.`, ar: `تم سحب صلاحية الوصول إلى ${link.institutionName ?? 'مصرفك'} من جهة مصرفك.` }), '/dashboard/account');
  }
  return json({ ok: true });
});
