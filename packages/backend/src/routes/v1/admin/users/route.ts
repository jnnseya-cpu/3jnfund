import { desc } from 'drizzle-orm';
import { getDb, schema } from '@3jn/backend/db';
import { route, json } from '@3jn/backend/http';
import { requireRole, toPublicUser } from '@3jn/backend/auth';

export const dynamic = 'force-dynamic';

export const GET = route(async () => {
  await requireRole('ADMIN', 'SUPPORT', 'COMPLIANCE_OFFICER', 'ACCOUNTING_OPERATOR');
  const rows = await getDb().select().from(schema.users).orderBy(desc(schema.users.createdAt)).limit(1000);
  return json({ users: rows.map(toPublicUser) });
});
