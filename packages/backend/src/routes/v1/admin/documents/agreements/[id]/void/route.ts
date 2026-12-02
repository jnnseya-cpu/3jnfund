import { z } from 'zod';
import { route, json, readJson } from '@3jn/backend/http';
import { requireRole } from '@3jn/backend/auth';
import { voidAgreement } from '@3jn/backend/documents';

type Ctx = { params: Promise<{ id: string }> };
const body = z.object({ reason: z.string().min(3).max(500) });

/** Cancel an unsigned agreement (for example after a refund). Signed agreements can never be changed. */
export const POST = route<Ctx>(async (req, { params }) => {
  const staff = await requireRole('ADMIN');
  const { id } = await params;
  const input = await readJson(req, body);
  return json({ agreement: await voidAgreement(staff.id, id, input.reason) });
});
