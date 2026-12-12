import { and, desc, eq, notInArray, type SQL } from 'drizzle-orm';
import { getDb, schema } from '@3jn/backend/db';
import { route, json } from '@3jn/backend/http';
import { requireRole } from '@3jn/backend/auth';

export const dynamic = 'force-dynamic';

/** Agent run history. Filters: ?status=AWAITING_APPROVAL&agent=kyc-compliance&subjectId=... */
export const GET = route(async (req) => {
  const staff = await requireRole('ADMIN', 'COMPLIANCE_OFFICER', 'ACCOUNTING_OPERATOR');
  const q = new URL(req.url).searchParams;
  const r = schema.agentRuns;
  const where: SQL[] = [];
  if (q.get('status')) where.push(eq(r.status, q.get('status')!));
  if (q.get('agent')) where.push(eq(r.agent, q.get('agent')!));
  if (q.get('subjectId')) where.push(eq(r.subjectId, q.get('subjectId')!));
  // Identity and listing reviews are for compliance and admins, not accounting.
  if (staff.role === 'ACCOUNTING_OPERATOR') where.push(notInArray(r.agent, ['kyc-compliance', 'listing-review']));
  const limit = Math.min(Math.max(1, Number.parseInt(q.get('limit') ?? '100', 10) || 100), 200);
  const rows = await getDb().select().from(r).where(where.length ? and(...where) : undefined).orderBy(desc(r.createdAt)).limit(limit);
  return json({ runs: rows.map((x) => ({ ...x, createdAt: x.createdAt.toISOString(), finishedAt: x.finishedAt?.toISOString() ?? null, decidedAt: x.decidedAt?.toISOString() ?? null })) });
});
