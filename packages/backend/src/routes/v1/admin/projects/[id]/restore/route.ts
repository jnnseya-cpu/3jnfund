import { ApiError, route, json } from '@3jn/backend/http';
import { requireRole } from '@3jn/backend/auth';
import { toPublicProject } from '@3jn/backend/projects';
import { restoreProject } from '@3jn/backend/project-delete';

type Ctx = { params: Promise<{ id: string }> };

/** An admin brings a withdrawn raise back to its founder as a draft (see restoreProject). */
export const POST = route<Ctx>(async (_req, { params }) => {
  const admin = await requireRole('ADMIN');
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw new ApiError(404, 'Project not found.');
  return json(toPublicProject(await restoreProject(id, admin.id)));
});
