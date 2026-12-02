import { z } from 'zod';
import { route, json, readJson } from '@3jn/backend/http';
import { requireRole } from '@3jn/backend/auth';
import { reviewRequest } from '@3jn/backend/documents';

type Ctx = { params: Promise<{ id: string }> };
const body = z.object({ decision: z.enum(['ACCEPT', 'REJECT']), note: z.string().max(2000).optional() });

/** Accept an uploaded document, or send it back with what to fix. */
export const POST = route<Ctx>(async (req, { params }) => {
  const staff = await requireRole('ADMIN', 'COMPLIANCE_OFFICER');
  const { id } = await params;
  const input = await readJson(req, body);
  return json({ request: await reviewRequest(staff.id, id, input.decision, input.note) });
});
