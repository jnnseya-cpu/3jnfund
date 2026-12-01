import { z } from 'zod';
import { eq } from 'drizzle-orm';
import { getDb, schema } from '@3jn/backend/db';
import { route, json, readJson, ApiError } from '@3jn/backend/http';
import { requireRole, toPublicUser, destroyAllSessionsForUser } from '@3jn/backend/auth';
import { audit } from '@3jn/backend/audit';

type Ctx = { params: Promise<{ id: string }> };

const body = z.object({
  role: z.enum(['INVESTOR', 'PROJECT_OWNER', 'ADMIN', 'SUPER_ADMIN', 'COMPLIANCE_OFFICER', 'SUPPORT', 'ACCOUNTING_OPERATOR']).optional(),
  accountStatus: z.enum(['ACTIVE', 'SUSPENDED']).optional(),
});

/** Admins can suspend/reactivate; only super admins can change roles. */
export const PATCH = route<Ctx>(async (req, { params }) => {
  const admin = await requireRole('ADMIN');
  const { id } = await params;
  const input = await readJson(req, body);
  if (id === admin.id) throw new ApiError(400, 'You cannot change your own account here.');
  if (input.role && admin.role !== 'SUPER_ADMIN') throw new ApiError(403, 'Only a super admin can change roles.', 'FORBIDDEN');

  const db = getDb();
  const [target] = await db.select().from(schema.users).where(eq(schema.users.id, id));
  if (!target) throw new ApiError(404, 'User not found.');
  if (target.role === 'SUPER_ADMIN' && admin.role !== 'SUPER_ADMIN') throw new ApiError(403, 'You cannot change a super admin.', 'FORBIDDEN');

  const [updated] = await db
    .update(schema.users)
    .set({ ...(input.role && { role: input.role }), ...(input.accountStatus && { accountStatus: input.accountStatus }), updatedAt: new Date() })
    .where(eq(schema.users.id, id))
    .returning();
  if (input.accountStatus === 'SUSPENDED') await destroyAllSessionsForUser(id);
  await audit({ actorId: admin.id, action: 'admin.user_updated', entityType: 'user', entityId: id, details: input });
  return json({ user: toPublicUser(updated) });
});
