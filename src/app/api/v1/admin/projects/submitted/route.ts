import { asc, eq, inArray } from 'drizzle-orm';
import { getDb, schema } from '@/server/db';
import { route, json } from '@/server/http';
import { requireRole } from '@/server/auth';
import { toPublicProject } from '@/server/projects';

export const dynamic = 'force-dynamic';

/** Projects waiting for review, oldest first. */
export const GET = route(async () => {
  await requireRole('ADMIN', 'COMPLIANCE_OFFICER');
  const p = schema.projects;
  const rows = await getDb()
    .select({ project: p, ownerName: schema.users.name, ownerKyc: schema.users.kycStatus })
    .from(p)
    .innerJoin(schema.users, eq(p.ownerId, schema.users.id))
    .where(inArray(p.status, ['PENDING_REVIEW', 'SUBMITTED']))
    .orderBy(asc(p.submittedAt));
  return json({ projects: rows.map((r) => ({ ...toPublicProject(r.project, r.ownerName), ownerKycStatus: r.ownerKyc })) });
});
