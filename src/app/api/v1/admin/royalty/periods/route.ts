import { desc, eq, inArray } from 'drizzle-orm';
import { getDb, schema } from '@/server/db';
import { route, json } from '@/server/http';
import { requireRole } from '@/server/auth';
import { periodView } from '@/server/royalty';

/** Staff queue: periods needing review, overdue reports and payments, and recent settlements. */
export const GET = route(async () => {
  await requireRole('ADMIN', 'COMPLIANCE_OFFICER', 'ACCOUNTING_OPERATOR');
  const rows = await getDb()
    .select({ period: schema.royaltyPeriods, title: schema.projects.title, slug: schema.projects.slug, ownerName: schema.users.name })
    .from(schema.royaltyPeriods)
    .innerJoin(schema.projects, eq(schema.royaltyPeriods.projectId, schema.projects.id))
    .innerJoin(schema.users, eq(schema.projects.ownerId, schema.users.id))
    .where(inArray(schema.royaltyPeriods.status, ['EVIDENCE_RECEIVED', 'RECONCILED', 'DISPUTED', 'OVERDUE', 'PAYABLE', 'PAYING', 'SETTLED']))
    .orderBy(desc(schema.royaltyPeriods.updatedAt))
    .limit(200);
  return json({ periods: rows.map((r) => ({ ...periodView(r.period), projectTitle: r.title, slug: r.slug, ownerName: r.ownerName })) });
});
