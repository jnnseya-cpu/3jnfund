import { z } from 'zod';
import { route, json, readJson, rateLimit, clientIp, ApiError } from '@3jn/backend/http';
import { requireUser } from '@3jn/backend/auth';
import { signAgreement } from '@3jn/backend/documents';

type Ctx = { params: Promise<{ id: string }> };
const body = z.object({ fullName: z.string().min(1).max(200), agree: z.literal(true, { errorMap: () => ({ message: 'Tick the box to confirm you have read and agree to the agreement.' }) }) });

/** Electronic signature: the user types their full name and confirms. */
export const POST = route<Ctx>(async (req, { params }) => {
  const user = await requireUser();
  await rateLimit(`sign:${user.id}`, 20, 60 * 60_000);
  if (user.kycStatus !== 'APPROVED') throw new ApiError(403, 'Verify your identity before signing agreements.', 'KYC_REQUIRED');
  const { id } = await params;
  const input = await readJson(req, body);
  const agreement = await signAgreement(user.id, id, { fullName: input.fullName, ip: clientIp(req), userAgent: req.headers.get('user-agent') });
  return json({ agreement: { id: agreement.id, status: agreement.status, signedAt: agreement.signedAt, signerName: agreement.signerName, signatureHash: agreement.signatureHash } });
});
