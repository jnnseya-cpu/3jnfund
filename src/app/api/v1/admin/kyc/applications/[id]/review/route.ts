import { z } from 'zod';
import { eq } from 'drizzle-orm';
import { getDb, schema } from '@/server/db';
import { route, json, readJson, ApiError } from '@/server/http';
import { requireRole } from '@/server/auth';
import { toPublicKyc } from '@/server/kyc';
import { audit, notify } from '@/server/audit';

type Ctx = { params: Promise<{ id: string }> };
const body = z.object({ status: z.enum(['APPROVED', 'REJECTED']), adminNotes: z.string().max(5000).optional() });

const handler = route<Ctx>(async (req, { params }) => {
  const reviewer = await requireRole('ADMIN', 'COMPLIANCE_OFFICER');
  const { id } = await params;
  const { status, adminNotes } = await readJson(req, body);
  if (status === 'REJECTED' && !adminNotes?.trim()) throw new ApiError(400, 'Please give a reason so the person can fix it.');

  const db = getDb();
  const updated = await db.transaction(async (tx) => {
    const [k] = await tx.select().from(schema.kycApplications).where(eq(schema.kycApplications.id, id)).for('update');
    if (!k) throw new ApiError(404, 'Application not found.');
    if (k.status !== 'SUBMITTED') throw new ApiError(400, 'This application has already been reviewed.');
    if (k.userId === reviewer.id) throw new ApiError(403, 'You cannot review your own application.', 'FORBIDDEN');
    const [u] = await tx
      .update(schema.kycApplications)
      .set({ status, adminNotes: adminNotes ?? null, reviewedBy: reviewer.id, reviewedAt: new Date(), updatedAt: new Date() })
      .where(eq(schema.kycApplications.id, id))
      .returning();
    await tx.update(schema.users).set({ kycStatus: status, updatedAt: new Date() }).where(eq(schema.users.id, k.userId));
    return u;
  });

  await notify(
    updated.userId,
    status === 'APPROVED' ? 'Identity verified' : 'Verification needs attention',
    status === 'APPROVED' ? 'You can now invest and raise on 3JN Fund.' : adminNotes ?? '',
    '/dashboard/account?tab=verification'
  );
  await audit({ actorId: reviewer.id, action: `kyc.${status.toLowerCase()}`, entityType: 'kyc', entityId: id, details: { adminNotes } });
  return json(toPublicKyc(updated));
});

export const PATCH = handler;
export const POST = handler;
