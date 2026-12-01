import { desc, eq } from 'drizzle-orm';
import { getDb, schema } from '@3jn/backend/db';
import { route, json } from '@3jn/backend/http';
import { requireRole } from '@3jn/backend/auth';

export const dynamic = 'force-dynamic';

/** Founder payouts with their status (automated; shown for oversight). */
export const GET = route(async () => {
  await requireRole('ADMIN', 'ACCOUNTING_OPERATOR');
  const rows = await getDb()
    .select({ payout: schema.payouts, title: schema.projects.title, slug: schema.projects.slug, ownerName: schema.users.name, ownerStripe: schema.users.stripeConnectStatus })
    .from(schema.payouts)
    .innerJoin(schema.projects, eq(schema.payouts.projectId, schema.projects.id))
    .innerJoin(schema.users, eq(schema.payouts.ownerId, schema.users.id))
    .orderBy(desc(schema.payouts.createdAt))
    .limit(200);
  return json({
    campaigns: rows.map((r) => ({
      id: r.payout.id, projectId: r.payout.projectId, title: r.title, slug: r.slug, ownerName: r.ownerName, ownerStripeStatus: r.ownerStripe,
      currency: r.payout.currency, raisedAmount: r.payout.grossAmount, successFee: r.payout.successFee, netAmount: r.payout.netAmount,
      status: r.payout.status, transferReference: r.payout.transferReference, error: r.payout.error,
      paidAt: r.payout.paidAt?.toISOString() ?? null, createdAt: r.payout.createdAt.toISOString(),
    })),
  });
});
