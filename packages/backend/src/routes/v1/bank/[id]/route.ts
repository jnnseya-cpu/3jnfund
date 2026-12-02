import { and, eq } from 'drizzle-orm';
import { getDb, schema } from '@3jn/backend/db';
import { route, json, ApiError } from '@3jn/backend/http';
import { requireUser } from '@3jn/backend/auth';
import { audit } from '@3jn/backend/audit';
import { decryptToken, plaid } from '@3jn/backend/plaid';
import { requirePlaid } from '@3jn/backend/bank';

type Ctx = { params: Promise<{ id: string }> };

/** Removes a linked bank: Plaid's access is revoked and the link is kept only as a record. */
export const DELETE = route<Ctx>(async (_req, { params }) => {
  requirePlaid();
  const user = await requireUser();
  const { id } = await params;
  const db = getDb();
  const [link] = await db.select().from(schema.bankLinks).where(and(eq(schema.bankLinks.id, id), eq(schema.bankLinks.userId, user.id)));
  if (!link || link.status === 'REVOKED') throw new ApiError(404, 'Bank link not found.');
  try {
    await plaid.remove(decryptToken(link.accessTokenEnc));
  } catch (e) {
    // Still unlink here; Plaid access is useless without the stored token.
    console.warn('[plaid] item/remove failed', e instanceof Error ? e.message : e);
  }
  await db.update(schema.bankLinks).set({ status: 'REVOKED', accessTokenEnc: 'removed', updatedAt: new Date() }).where(eq(schema.bankLinks.id, link.id));
  await audit({ actorId: user.id, action: 'bank.unlinked', entityType: 'bank_link', entityId: link.id });
  return json({ ok: true });
});
