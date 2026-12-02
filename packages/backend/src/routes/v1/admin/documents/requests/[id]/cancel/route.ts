import { route, json } from '@3jn/backend/http';
import { requireRole } from '@3jn/backend/auth';
import { cancelRequest } from '@3jn/backend/documents';

type Ctx = { params: Promise<{ id: string }> };

/** Cancel a request that is no longer needed (it then no longer blocks a payout). */
export const POST = route<Ctx>(async (_req, { params }) => {
  const staff = await requireRole('ADMIN', 'COMPLIANCE_OFFICER');
  const { id } = await params;
  return json({ request: await cancelRequest(staff.id, id) });
});
