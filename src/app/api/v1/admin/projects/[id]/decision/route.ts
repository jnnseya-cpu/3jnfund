import { z } from 'zod';
import { eq } from 'drizzle-orm';
import { getDb, schema } from '@/server/db';
import { route, json, readJson, ApiError } from '@/server/http';
import { requireRole } from '@/server/auth';
import { toPublicProject } from '@/server/projects';
import { audit, notify } from '@/server/audit';

type Ctx = { params: Promise<{ id: string }> };

const body = z.object({
  decision: z.enum(['LIVE', 'REJECTED', 'REVISION_REQUESTED']),
  notes: z.string().max(5000).optional(),
});

export const POST = route<Ctx>(async (req, { params }) => {
  const reviewer = await requireRole('ADMIN', 'COMPLIANCE_OFFICER');
  const { id } = await params;
  const { decision, notes } = await readJson(req, body);
  const db = getDb();
  const [row] = await db
    .select({ project: schema.projects, ownerKyc: schema.users.kycStatus })
    .from(schema.projects)
    .innerJoin(schema.users, eq(schema.projects.ownerId, schema.users.id))
    .where(eq(schema.projects.id, id));
  if (!row) throw new ApiError(404, 'Project not found.');
  if (!['PENDING_REVIEW', 'SUBMITTED'].includes(row.project.status)) throw new ApiError(400, 'This project is not waiting for review.');
  if (decision !== 'LIVE' && !notes?.trim()) throw new ApiError(400, 'Please explain the decision so the founder knows what to change.');
  if (decision === 'LIVE' && row.ownerKyc !== 'APPROVED') {
    throw new ApiError(400, "The founder's identity must be verified before the project can go live.", 'OWNER_KYC_REQUIRED');
  }

  const now = new Date();
  const [updated] = await db
    .update(schema.projects)
    .set({
      status: decision,
      reviewNotes: notes ?? null,
      reviewedBy: reviewer.id,
      updatedAt: now,
      ...(decision === 'LIVE' && {
        launchedAt: now,
        endDate: new Date(now.getTime() + row.project.campaignDurationDays * 86400_000),
      }),
    })
    .where(eq(schema.projects.id, id))
    .returning();

  const msg = {
    LIVE: ['Your project is live', `${updated.title} is now open to investors.`],
    REJECTED: ['Your project was not approved', notes ?? ''],
    REVISION_REQUESTED: ['Changes requested on your project', notes ?? ''],
  }[decision];
  await notify(updated.ownerId, msg[0], msg[1], `/projects/${updated.slug}`);
  await audit({ actorId: reviewer.id, action: `project.${decision.toLowerCase()}`, entityType: 'project', entityId: id, details: { notes } });
  return json(toPublicProject(updated));
});
