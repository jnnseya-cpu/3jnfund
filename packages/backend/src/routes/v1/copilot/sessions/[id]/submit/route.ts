import { route, json, readJson } from '@3jn/backend/http';
import { requireRole } from '@3jn/backend/auth';
import { toPublicProject } from '@3jn/backend/projects';
import { submitSchema, submitSession } from '@3jn/backend/copilot';

type Ctx = { params: Promise<{ id: string }> };

/** The founder confirms the declarations and submits. AI reviewers assess and publish it. */
export const POST = route<Ctx>(async (req, { params }) => {
  const owner = await requireRole('PROJECT_OWNER');
  const row = await submitSession(owner, (await params).id, await readJson(req, submitSchema));
  return json(toPublicProject(row, owner.name));
});
