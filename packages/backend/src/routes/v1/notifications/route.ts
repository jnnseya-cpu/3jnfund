import { desc, eq } from 'drizzle-orm';
import { getDb, schema } from '@3jn/backend/db';
import { route, json } from '@3jn/backend/http';
import { requireUser } from '@3jn/backend/auth';

export const dynamic = 'force-dynamic';

/** Latest 30 notifications for the signed-in user, newest first. */
export const GET = route(async () => {
  const user = await requireUser();
  const rows = await getDb()
    .select()
    .from(schema.notifications)
    .where(eq(schema.notifications.userId, user.id))
    .orderBy(desc(schema.notifications.createdAt))
    .limit(30);
  return json(
    rows.map((n) => ({
      id: n.id,
      userId: n.userId,
      title: n.title,
      description: n.description,
      link: n.link,
      read: n.read,
      date: n.createdAt.toISOString(),
    }))
  );
});
