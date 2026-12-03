import { desc, eq, sql } from 'drizzle-orm';
import { getDb, schema } from '@3jn/backend/db';
import { route, json } from '@3jn/backend/http';
import { requireRole } from '@3jn/backend/auth';
import { errorWatchStatus } from '@3jn/backend/error-watch';

/** Errors seen on the live site, newest first, with the error watch's set-up. */
export const GET = route(async (req) => {
  await requireRole('ADMIN', 'SUPER_ADMIN');
  const status = new URL(req.url).searchParams.get('status');
  const t = schema.errorEvents;
  const rows = await getDb()
    .select()
    .from(t)
    .where(status && ['open', 'reported', 'resolved', 'ignored'].includes(status) ? eq(t.status, status) : sql`${t.status} in ('open', 'reported')`)
    .orderBy(desc(t.lastSeenAt))
    .limit(200);
  return json({ errors: rows, setup: errorWatchStatus() });
});
