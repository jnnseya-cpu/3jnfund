import { desc, eq, inArray, and } from 'drizzle-orm';
import { getDb, schema } from '@3jn/backend/db';
import { route, json } from '@3jn/backend/http';
import { requireUser } from '@3jn/backend/auth';

export const dynamic = 'force-dynamic';

/** The signed-in investor's investments (paid and pending), newest first. */
export const GET = route(async () => {
  const user = await requireUser();
  const i = schema.investments;
  const p = schema.projects;
  const rows = await getDb()
    .select({ inv: i, title: p.title, type: p.type, slug: p.slug, imageHint: p.imageHint, imageUrl: p.imageUrl, category: p.category, currency: p.currency })
    .from(i)
    .innerJoin(p, eq(i.projectId, p.id))
    .where(and(eq(i.investorId, user.id), inArray(i.status, ['PAID', 'HELD', 'PAYMENT_PENDING'])))
    .orderBy(desc(i.createdAt));
  return json({
    investments: rows.map((r) => ({
      id: r.inv.id,
      investorId: r.inv.investorId,
      projectId: r.inv.projectId,
      investmentAmount: r.inv.amount,
      investorProcessingFeeAmount: r.inv.processingFee,
      equityPercentagePurchased: r.inv.equityPercentage,
      status: r.inv.status,
      createdAt: r.inv.createdAt.toISOString(),
      project: { title: r.title, type: r.type, slug: r.slug, imageHint: r.imageHint ?? undefined, imageUrl: r.imageUrl ?? undefined, category: r.category, currency: r.currency },
    })),
  });
});
