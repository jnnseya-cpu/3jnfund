import { desc } from 'drizzle-orm';
import { getDb, schema } from '@/server/db';
import { route, json } from '@/server/http';
import { requireRole, toPublicUser } from '@/server/auth';

export const dynamic = 'force-dynamic';

export const GET = route(async () => {
  await requireRole('ADMIN', 'SUPPORT', 'COMPLIANCE_OFFICER', 'ACCOUNTING_OPERATOR');
  const rows = await getDb().select().from(schema.users).orderBy(desc(schema.users.createdAt)).limit(1000);
  return json({ users: rows.map(toPublicUser) });
});
