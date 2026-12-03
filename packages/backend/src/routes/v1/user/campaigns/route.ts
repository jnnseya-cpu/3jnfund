import { and, desc, eq, isNull } from 'drizzle-orm';
import { getDb, schema } from '@3jn/backend/db';
import { route, json } from '@3jn/backend/http';
import { requireUser } from '@3jn/backend/auth';
import { toPublicProject } from '@3jn/backend/projects';

export const dynamic = 'force-dynamic';

/** The signed-in owner's projects, any status. */
export const GET = route(async () => {
  const user = await requireUser();
  const rows = await getDb()
    .select()
    .from(schema.projects)
    .where(and(eq(schema.projects.ownerId, user.id), isNull(schema.projects.withdrawnAt)))
    .orderBy(desc(schema.projects.createdAt));
  return json({ campaigns: rows.map((r) => toPublicProject(r, user.name)) });
});
