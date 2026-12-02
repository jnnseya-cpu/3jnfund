import { z } from 'zod';
import { eq } from 'drizzle-orm';
import { getDb, schema } from '@3jn/backend/db';
import { route, json, readJson, rateLimit, ApiError } from '@3jn/backend/http';
import { requireUser, verifyPassword, hashPassword, destroyAllSessionsForUser, createSession } from '@3jn/backend/auth';
import { audit } from '@3jn/backend/audit';
import { emit, L } from '@3jn/backend/comms';
import { passwordSchema } from '@3jn/backend/validation';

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
  await emit('security.password_changed', user.id, L('Your password was changed', 'Votre mot de passe a été modifié'), L('Your password was changed and other devices were signed out. If this was not you, reset your password now.', 'Votre mot de passe a été modifié et vos autres appareils ont été déconnectés. Si ce n’était pas vous, réinitialisez votre mot de passe maintenant.'), '/forgot-password');
  return json({ ok: true });
});
