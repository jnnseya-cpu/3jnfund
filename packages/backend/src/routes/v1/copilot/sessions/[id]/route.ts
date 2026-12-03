import { route, json } from '@3jn/backend/http';
import { requireRole } from '@3jn/backend/auth';
import { kick, ownSession, sessionView } from '@3jn/backend/copilot';

export const dynamic = 'force-dynamic';
type Ctx = { params: Promise<{ id: string }> };

export const GET = route<Ctx>(async (_req, { params }) => {
  const owner = await requireRole('PROJECT_OWNER');
  const s = await ownSession(owner.id, (await params).id);
  // The founder's page checks often: carry the work on if the last request finished a step or was cut off.
  if (s.status === 'RUNNING') await kick(s.id);
  return json(await sessionView(s));
});
