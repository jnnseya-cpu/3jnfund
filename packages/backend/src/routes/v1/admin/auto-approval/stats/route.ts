import { sql } from 'drizzle-orm';
import { getDb, schema } from '@3jn/backend/db';
import { route, json } from '@3jn/backend/http';
import { requireRole } from '@3jn/backend/auth';

export const dynamic = 'force-dynamic';

/** Review decision counts (all decisions are currently made by people). */
export const GET = route(async () => {
  await requireRole('ADMIN', 'COMPLIANCE_OFFICER');
  const rows = await getDb()
    .select({ action: schema.auditLogs.action, n: sql<number>`count(*)::int` })
    .from(schema.auditLogs)
    .where(sql`${schema.auditLogs.action} in ('kyc.approved','kyc.rejected','project.live','project.rejected','project.revision_requested')`)
    .groupBy(schema.auditLogs.action);
  const get = (a: string) => rows.find((r) => r.action === a)?.n ?? 0;
  const approved = get('kyc.approved') + get('project.live');
  const rejected = get('kyc.rejected') + get('project.rejected');
  const escalated = get('project.revision_requested');
  return json({ total: approved + rejected + escalated, approved, rejected, escalated });
});
