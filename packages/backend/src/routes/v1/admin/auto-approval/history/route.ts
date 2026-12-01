import { desc, sql } from 'drizzle-orm';
import { getDb, schema } from '@3jn/backend/db';
import { route, json } from '@3jn/backend/http';
import { requireRole } from '@3jn/backend/auth';

export const dynamic = 'force-dynamic';

export const GET = route(async () => {
  await requireRole('ADMIN', 'COMPLIANCE_OFFICER');
  const rows = await getDb()
    .select()
    .from(schema.auditLogs)
    .where(sql`${schema.auditLogs.action} like 'kyc.%' or ${schema.auditLogs.action} like 'project.%'`)
    .orderBy(desc(schema.auditLogs.createdAt))
    .limit(200);
  return json(
    rows.map((r) => ({
      id: r.id,
      type: r.entityType,
      entityId: r.entityId,
      decision: r.action.split('.')[1],
      reason: (r.details as { notes?: string; adminNotes?: string }).notes ?? (r.details as { adminNotes?: string }).adminNotes ?? '',
      createdAt: r.createdAt.toISOString(),
    }))
  );
});
