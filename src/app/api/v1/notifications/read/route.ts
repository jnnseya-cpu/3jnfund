import { z } from 'zod';
import { and, eq, inArray } from 'drizzle-orm';
import { getDb, schema } from '@/server/db';
import { route, json, readJson } from '@/server/http';
import { requireUser } from '@/server/auth';

const body = z.object({ ids: z.array(z.string().uuid()).max(100).optional() });

/** Marks the given notifications (or all) as read. */
export const POST = route(async (req) => {
  const user = await requireUser();
  const { ids } = await readJson(req, body);
  const where = ids?.length
    ? and(eq(schema.notifications.userId, user.id), inArray(schema.notifications.id, ids))
    : eq(schema.notifications.userId, user.id);
  await getDb().update(schema.notifications).set({ read: true }).where(where);
  return json({ ok: true });
});
