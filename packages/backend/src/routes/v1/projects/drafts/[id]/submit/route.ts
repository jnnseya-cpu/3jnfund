import { route, json, readJson, ApiError } from '@3jn/backend/http';
import { requireRole } from '@3jn/backend/auth';
import { getDb, schema } from '@3jn/backend/db';
import { eq } from 'drizzle-orm';
import { toPublicProject } from '@3jn/backend/projects';
import { projectInput, updateDraft } from '@3jn/backend/project-create';

type Ctx = { params: Promise<{ id: string }> };

/** Submits a founder's draft for review, with the values on the form. The risk must have been assessed first. */
export const POST = route<Ctx>(async (req, { params }) => {
  const owner = await requireRole('PROJECT_OWNER', 'ADMIN');
  const { id } = await params;
  const [assessed] = await getDb().select({ id: schema.riskAssessments.id }).from(schema.riskAssessments).where(eq(schema.riskAssessments.projectId, id)).limit(1);
  if (!assessed) throw new ApiError(409, 'The risk assessment has not finished yet.', 'RISK_REQUIRED');
  const input = await readJson(req, projectInput.passthrough());
  const row = await updateDraft(owner.id, id, { ...input, submit: true });
  return json(toPublicProject(row, owner.name));
});
