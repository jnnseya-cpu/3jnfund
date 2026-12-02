import { eq } from 'drizzle-orm';
import { getDb, schema } from '@3jn/backend/db';
import { route, json, ApiError } from '@3jn/backend/http';
import { requireRole } from '@3jn/backend/auth';
import { attemptPayout } from '@3jn/backend/lifecycle';
import { payoutBlockers } from '@3jn/backend/documents';
import { audit } from '@3jn/backend/audit';

type Ctx = { params: Promise<{ id: string }> };

/** Pays a founder now instead of waiting for the daily run. Returns the new status and anything still blocking it. */
export const POST = route<Ctx>(async (_req, { params }) => {
  const staff = await requireRole('ADMIN', 'ACCOUNTING_OPERATOR');
  const { id } = await params;
  const db = getDb();
  const [before] = await db.select().from(schema.payouts).where(eq(schema.payouts.id, id));
  if (!before) throw new ApiError(404, 'Payout not found.', 'NOT_FOUND');
  if (before.status === 'PAID') return json({ status: 'PAID', blockers: null });
  await attemptPayout(id);
  const [after] = await db.select().from(schema.payouts).where(eq(schema.payouts.id, id));
  await audit({ actorId: staff.id, action: 'payout.retry', entityType: 'payout', entityId: id, details: { before: before.status, after: after.status } });
  return json({ status: after.status, error: after.error, blockers: after.status === 'PAID' ? null : await payoutBlockers(after.projectId) });
});
