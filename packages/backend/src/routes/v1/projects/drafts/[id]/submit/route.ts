import { route, json, readJson, ApiError } from '@3jn/backend/http';
import { requireRole } from '@3jn/backend/auth';
import { getDb, schema } from '@3jn/backend/db';
import { eq } from 'drizzle-orm';
import { toPublicProject } from '@3jn/backend/projects';
import { projectInput, updateDraft } from '@3jn/backend/project-create';
import { checkRaiseMedia } from '@3jn/backend/project-media';

type Ctx = { params: Promise<{ id: string }> };

/** Submits a founder's draft for review, with the values on the form. The risk must have been assessed first. */
export const POST = route<Ctx>(async (req, { params }) => {
  const owner = await requireRole('PROJECT_OWNER', 'ADMIN');
  const { id } = await params;
  // Only the founder's own draft: anything else is simply not found.
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw new ApiError(404, 'Draft not found.', 'NOT_FOUND');
  const [own] = await getDb().select({ ownerId: schema.projects.ownerId }).from(schema.projects).where(eq(schema.projects.id, id));
  if (!own || own.ownerId !== owner.id) throw new ApiError(404, 'Draft not found.', 'NOT_FOUND');
  const [assessed] = await getDb().select({ id: schema.riskAssessments.id }).from(schema.riskAssessments).where(eq(schema.riskAssessments.projectId, id)).limit(1);
  if (!assessed) throw new ApiError(409, 'The risk assessment has not finished yet.', 'RISK_REQUIRED');
  const input = await readJson(req, projectInput.passthrough());
  await checkRaiseMedia(owner.id, input, { requireImage: true });
  const row = await updateDraft(owner.id, id, { ...input, submit: true });
  return json(toPublicProject(row, owner.name));
});
