import { desc } from 'drizzle-orm';
import { getDb, schema } from '@/server/db';
import { route, json } from '@/server/http';
import { requireRole } from '@/server/auth';

export const dynamic = 'force-dynamic';

export const GET = route(async () => {
  await requireRole('ADMIN');
  const rows = await getDb().select().from(schema.newsletters).orderBy(desc(schema.newsletters.createdAt)).limit(100);
  return json(rows.map((r) => ({ ...r, createdAt: r.createdAt.toISOString(), sentAt: r.createdAt.toISOString() })));
});
