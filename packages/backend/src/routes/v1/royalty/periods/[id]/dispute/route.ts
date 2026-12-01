import { z } from 'zod';
import { route, json, readJson } from '@3jn/backend/http';
import { requireRole } from '@3jn/backend/auth';
import { disputePeriod } from '@3jn/backend/royalty';

type Ctx = { params: Promise<{ id: string }> };
const body = z.object({ reason: z.string().trim().min(10, 'Explain what the founder needs to fix.').max(2000) });

/** Staff send a report back to the founder. Only people can dispute; the AI auditor never does. */
export const POST = route<Ctx>(async (req, { params }) => {
  const staff = await requireRole('ADMIN', 'COMPLIANCE_OFFICER', 'ACCOUNTING_OPERATOR');
  const { id } = await params;
  const { reason } = await readJson(req, body);
  await disputePeriod({ periodId: id, staffId: staff.id, reason });
  return json({ ok: true });
});
