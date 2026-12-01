import { route, json, readJson } from '@3jn/backend/http';
import { requireRole } from '@3jn/backend/auth';
import { mediaSchema, ownSession, sessionView, setMedia } from '@3jn/backend/copilot';

type Ctx = { params: Promise<{ id: string }> };

/** The founder's picture (required) and optional video: an uploaded file or a YouTube/Vimeo link. */
export const POST = route<Ctx>(async (req, { params }) => {
  const owner = await requireRole('PROJECT_OWNER');
  const { id } = await params;
  await setMedia(owner.id, id, await readJson(req, mediaSchema));
  return json(await sessionView(await ownSession(owner.id, id)));
});
