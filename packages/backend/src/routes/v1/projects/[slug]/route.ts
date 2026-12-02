import { eq, or } from 'drizzle-orm';
import { getDb, schema } from '@3jn/backend/db';
import { route, json, ApiError } from '@3jn/backend/http';
import { getCurrentUser, isStaff } from '@3jn/backend/auth';
import { toPublicProject } from '@3jn/backend/projects';
import { latestRisks } from '@3jn/backend/risk';

export const dynamic = 'force-dynamic';
type Ctx = { params: Promise<{ slug: string }> };

/** Public for live/funded/closed projects; drafts are visible to their owner and staff only. */
export const GET = route<Ctx>(async (_req, { params }) => {
  const { slug } = await params;
  const isUuid = /^[0-9a-f-]{36}$/i.test(slug);
  const p = schema.projects;
  const [row] = await getDb()
    .select({ project: p, ownerName: schema.users.name })
    .from(p)
    .innerJoin(schema.users, eq(p.ownerId, schema.users.id))
    .where(isUuid ? or(eq(p.slug, slug), eq(p.id, slug)) : eq(p.slug, slug))
    .limit(1);
  if (!row) throw new ApiError(404, 'Project not found.');

  if (!['LIVE', 'FUNDED', 'CLOSED'].includes(row.project.status)) {
    const user = await getCurrentUser();
    if (!user || (user.id !== row.project.ownerId && !isStaff(user))) throw new ApiError(404, 'Project not found.');
  }
  const risk = (await latestRisks([row.project.id], true)).get(row.project.id);
  // The founder-fit details (about a person) are for the founder and staff only.
  const viewer = await getCurrentUser();
  const own = !!viewer && (viewer.id === row.project.ownerId || isStaff(viewer));
  return json({ ...toPublicProject(row.project, row.ownerName), risk, seo: row.project.seo ?? null, ...(own ? { readiness: row.project.readiness ?? null } : {}) });
});
