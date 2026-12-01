import { desc, eq } from 'drizzle-orm';
import { getDb, schema } from '@3jn/backend/db';
import { route, json } from '@3jn/backend/http';
import { requireRole } from '@3jn/backend/auth';

export const dynamic = 'force-dynamic';

export const GET = route(async () => {
  await requireRole('ADMIN', 'COMPLIANCE_OFFICER');
  const a = schema.auditLogs;
  const rows = await getDb()
    .select({ log: a, actorName: schema.users.name, actorEmail: schema.users.email, actorRole: schema.users.role })
    .from(a)
    .leftJoin(schema.users, eq(a.actorId, schema.users.id))
    .orderBy(desc(a.createdAt))
    .limit(500);
  return json({
    logs: rows.map((r) => ({
      id: r.log.id,
      action: r.log.action,
      entityType: r.log.entityType,
      entityId: r.log.entityId,
      details: r.log.details,
      ip: r.log.ip,
      actor: r.log.actorId ? { id: r.log.actorId, name: r.actorName, email: r.actorEmail, role: r.actorRole } : null,
      timestamp: r.log.createdAt.toISOString(),
    })),
  });
});
