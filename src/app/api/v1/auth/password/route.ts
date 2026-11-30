import { z } from 'zod';
import { eq } from 'drizzle-orm';
import { getDb, schema } from '@/server/db';
import { route, json, readJson, rateLimit, ApiError } from '@/server/http';
import { requireUser, verifyPassword, hashPassword, destroyAllSessionsForUser, createSession } from '@/server/auth';
import { audit } from '@/server/audit';
import { passwordSchema } from '@/server/validation';

const body = z.object({ currentPassword: z.string().min(1), newPassword: passwordSchema });

export const POST = route(async (req) => {
  const user = await requireUser();
  rateLimit(`pwchange:${user.id}`, 5, 15 * 60_000);
  const input = await readJson(req, body);
  if (!(await verifyPassword(input.currentPassword, user.passwordHash))) {
    throw new ApiError(400, 'Your current password is incorrect.', 'INVALID_PASSWORD');
  }
  await getDb().update(schema.users).set({ passwordHash: await hashPassword(input.newPassword), updatedAt: new Date() }).where(eq(schema.users.id, user.id));
  // Sign out every other device, keep this one signed in.
  await destroyAllSessionsForUser(user.id);
  await createSession(user.id);
  await audit({ actorId: user.id, action: 'auth.password_changed', entityType: 'user', entityId: user.id });
  return json({ ok: true });
});
