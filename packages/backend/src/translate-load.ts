import 'server-only';
import { eq } from 'drizzle-orm';
import { getDb, schema } from './db';
import { toPublicProject } from './projects';
import { latestRisks } from './risk';

/** A raise as its page shows it (the same texts the page translates), for translating it in the background. */
export async function loadForTranslation(projectId: string) {
  const [row] = await getDb()
    .select({ project: schema.projects, ownerName: schema.users.name })
    .from(schema.projects)
    .innerJoin(schema.users, eq(schema.projects.ownerId, schema.users.id))
    .where(eq(schema.projects.id, projectId));
  if (!row) return null;
  const risk = (await latestRisks([projectId], true)).get(projectId) ?? null;
  return { project: toPublicProject(row.project, row.ownerName) as Record<string, unknown>, risk: risk as Record<string, unknown> | null };
}
