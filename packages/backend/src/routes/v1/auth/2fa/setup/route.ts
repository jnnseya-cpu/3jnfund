import { z } from 'zod';
import { eq } from 'drizzle-orm';
import { getDb, schema } from '@3jn/backend/db';
import { route, json, readJson, rateLimit, ApiError } from '@3jn/backend/http';
import { requireUser, verifyPassword } from '@3jn/backend/auth';
import { newSecret, otpauthUrl, seal } from '@3jn/backend/security/totp';

const body = z.object({ password: z.string().min(1, 'Enter your password.').max(200) });

/** Step 1: after the password is confirmed, a new secret to scan into the authenticator app. */
export const POST = route(async (req) => {
  const user = await requireUser();
  await rateLimit(`2fa-setup:${user.id}`, 10, 60 * 60_000);
  const { password } = await readJson(req, body);
  if (!(await verifyPassword(password, user.passwordHash))) throw new ApiError(400, 'Your password is incorrect.', 'INVALID_PASSWORD');
  if (user.totpEnabledAt) throw new ApiError(409, 'Two-step sign-in is already on.', 'ALREADY_ON');
  const secret = newSecret();
  await getDb().update(schema.users).set({ totpPendingEnc: seal(secret) }).where(eq(schema.users.id, user.id));
  return json({ secret, otpauthUrl: otpauthUrl(secret, user.email) });
});
