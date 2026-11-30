import { desc, eq } from 'drizzle-orm';
import { getDb, schema } from '@/server/db';
import { route, json } from '@/server/http';
import { requireUser } from '@/server/auth';
import { toPublicProject } from '@/server/projects';

export const dynamic = 'force-dynamic';

/** The signed-in owner's projects, any status. */
export const GET = route(async () => {
  const user = await requireUser();
  const rows = await getDb()
    .select()
    .from(schema.projects)
    .where(eq(schema.projects.ownerId, user.id))
    .orderBy(desc(schema.projects.createdAt));
  return json({ campaigns: rows.map((r) => toPublicProject(r, user.name)) });
});
