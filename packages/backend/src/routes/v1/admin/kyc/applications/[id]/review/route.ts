import { z } from 'zod';
import { route, json, readJson } from '@3jn/backend/http';
import { requireRole } from '@3jn/backend/auth';
import { toPublicKyc } from '@3jn/backend/kyc';
import { reviewKyc } from '@3jn/backend/decisions';

type Ctx = { params: Promise<{ id: string }> };
const body = z.object({ status: z.enum(['APPROVED', 'REJECTED']), adminNotes: z.string().max(5000).optional() });

const handler = route<Ctx>(async (req, { params }) => {
  const reviewer = await requireRole('ADMIN', 'COMPLIANCE_OFFICER');
  const { id } = await params;
  const { status, adminNotes } = await readJson(req, body);
  const updated = await reviewKyc({ applicationId: id, status, notes: adminNotes, reviewerId: reviewer.id });
  return json(toPublicKyc(updated));
});

export const PATCH = handler;
export const POST = handler;
