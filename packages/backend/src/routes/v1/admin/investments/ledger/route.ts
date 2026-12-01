import { desc, eq } from 'drizzle-orm';
import { getDb, schema } from '@3jn/backend/db';
import { route, json } from '@3jn/backend/http';
import { requireRole } from '@3jn/backend/auth';

export const dynamic = 'force-dynamic';

export const GET = route(async () => {
  await requireRole('ADMIN', 'ACCOUNTING_OPERATOR', 'COMPLIANCE_OFFICER');
  const i = schema.investments;
  const p = schema.projects;
  const u = schema.users;
  const rows = await getDb()
    .select({ inv: i, title: p.title, type: p.type, slug: p.slug, currency: p.currency, investorName: u.name, investorEmail: u.email })
    .from(i)
    .innerJoin(p, eq(i.projectId, p.id))
    .innerJoin(u, eq(i.investorId, u.id))
    .orderBy(desc(i.createdAt))
    .limit(500);
  return json({
    investments: rows.map((r) => ({
      id: r.inv.id,
      investorId: r.inv.investorId,
      investorName: r.investorName,
      investorEmail: r.investorEmail,
      projectId: r.inv.projectId,
      investmentAmount: r.inv.amount,
      investorProcessingFeeAmount: r.inv.processingFee,
      equityPercentagePurchased: r.inv.equityPercentage,
      status: r.inv.status,
      paymentReference: r.inv.paymentReference,
      createdAt: r.inv.createdAt.toISOString(),
      project: { title: r.title, type: r.type, slug: r.slug, currency: r.currency },
    })),
  });
});
