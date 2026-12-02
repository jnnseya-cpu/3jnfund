import { eq } from 'drizzle-orm';
import { getDb, schema } from '@3jn/backend/db';
import { route, json, ApiError } from '@3jn/backend/http';
import { emit } from '@3jn/backend/comms';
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
    await emit('bank.reconnect_needed', link.userId, 'Reconnect your bank', `Your link to ${link.institutionName ?? 'your bank'} needs you to sign in again.`, '/dashboard/account');
  } else if (status === 'REVOKED' && link.status !== 'REVOKED') {
    await emit('bank.access_revoked', link.userId, 'Bank link removed', `Access to ${link.institutionName ?? 'your bank'} was withdrawn at your bank.`, '/dashboard/account');
  }
  return json({ ok: true });
});
