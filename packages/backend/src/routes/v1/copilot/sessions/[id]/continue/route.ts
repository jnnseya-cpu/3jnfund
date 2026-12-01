import { route, json } from '@3jn/backend/http';
import { requireRole } from '@3jn/backend/auth';
import { resume, sessionView } from '@3jn/backend/copilot';

type Ctx = { params: Promise<{ id: string }> };

/** Continues after a top-up or a failed step. */
export const POST = route<Ctx>(async (_req, { params }) => {
  const owner = await requireRole('PROJECT_OWNER');
  return json(await sessionView(await resume(owner.id, (await params).id)));
});
