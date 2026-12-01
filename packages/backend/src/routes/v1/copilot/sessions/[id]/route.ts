import { route, json } from '@3jn/backend/http';
import { requireRole } from '@3jn/backend/auth';
import { ownSession, sessionView } from '@3jn/backend/copilot';

export const dynamic = 'force-dynamic';
type Ctx = { params: Promise<{ id: string }> };

export const GET = route<Ctx>(async (_req, { params }) => {
  const owner = await requireRole('PROJECT_OWNER');
  return json(await sessionView(await ownSession(owner.id, (await params).id)));
});
