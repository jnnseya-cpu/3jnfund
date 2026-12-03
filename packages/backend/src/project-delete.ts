import 'server-only';
import { and, eq, inArray } from 'drizzle-orm';
import { getDb, schema } from './db';
import { ApiError } from './http';
import { audit } from './audit';
import { refundInvestment } from './lifecycle';

/** Investment states that mean money was taken, or may still arrive: such a raise is withdrawn, never erased. */
const MONEY = ['PAID', 'HELD', 'REFUNDED', 'PAYMENT_PENDING'] as const;

/**
 * A founder deletes their raise.
 * - No investor money involved (draft, in review, sent back, rejected, or live with no payments): deleted for good.
 * - Investors have paid: the raise is withdrawn. It closes, disappears from the site and the founder's dashboard,
 *   every investor is refunded (amount + 2% fee; the provider's own fee is not refundable), and the records are
 *   kept for investors and the accounts. Payments still in progress are refunded by the daily job if they complete.
 * - A raise that succeeded cannot be deleted: investors hold agreements with the founder.
 */
export async function deleteProject(projectId: string, actorId: string) {
  const db = getDb();
  const [project] = await db.select().from(schema.projects).where(eq(schema.projects.id, projectId));
  if (!project || project.withdrawnAt) throw new ApiError(404, 'Project not found.', 'NOT_FOUND');
  const [payout] = await db.select({ id: schema.payouts.id }).from(schema.payouts).where(eq(schema.payouts.projectId, projectId)).limit(1);
  if (project.outcome === 'SUCCESS' || project.status === 'FUNDED' || payout) {
    throw new ApiError(409, 'This raise reached its goal and investors now hold agreements with you, so it cannot be deleted. Contact support@3jncrowdfunding.com if something needs to change.', 'FUNDED_CANNOT_DELETE');
  }

  const invs = await db.select().from(schema.investments).where(eq(schema.investments.projectId, projectId));
  const withMoney = invs.filter((i) => (MONEY as readonly string[]).includes(i.status));

  if (!withMoney.length) {
    await db.transaction(async (tx) => {
      // Only unpaid, abandoned checkouts can be left; they go with the raise.
      if (invs.length) await tx.delete(schema.investments).where(eq(schema.investments.projectId, projectId));
      await tx.delete(schema.projects).where(eq(schema.projects.id, projectId));
    });
    await audit({ actorId, action: 'project.deleted', entityType: 'project', entityId: projectId, details: { title: project.title, status: project.status } });
    return { result: 'deleted' as const, refunded: 0, refundsPending: 0 };
  }

  const now = new Date();
  const [closed] = await db
    .update(schema.projects)
    .set({ status: 'CLOSED', outcome: 'FAILED', closedAt: project.closedAt ?? now, withdrawnAt: now, updatedAt: now })
    .where(and(eq(schema.projects.id, projectId), inArray(schema.projects.status, ['DRAFT', 'SUBMITTED', 'PENDING_REVIEW', 'LIVE', 'CLOSED', 'REJECTED', 'REVISION_REQUESTED'])))
    .returning();
  if (!closed) throw new ApiError(409, 'This raise just changed. Reload the page and try again.', 'CHANGED');

  let refunded = 0;
  let refundsPending = 0;
  for (const inv of withMoney.filter((i) => i.status === 'PAID')) {
    try {
      await refundInvestment(inv, project.title, 'withdrawn');
      refunded++;
    } catch (e) {
      // Retried by the daily job until it goes through.
      refundsPending++;
      await audit({ action: 'refund.failed', entityType: 'investment', entityId: inv.id, details: { error: e instanceof Error ? e.message : String(e) } });
    }
  }
  await audit({ actorId, action: 'project.withdrawn', entityType: 'project', entityId: projectId, details: { title: project.title, raised: project.raisedAmount, refunded, refundsPending } });
  return { result: 'withdrawn' as const, refunded, refundsPending };
}
