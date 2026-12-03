import { z } from 'zod';
import { eq } from 'drizzle-orm';
import { getDb, schema } from '@3jn/backend/db';
import { route, json, readJson, rateLimit, rateLimitIp, clientIp, ApiError } from '@3jn/backend/http';
import { getDummyHash, verifyPassword } from '@3jn/backend/auth';
import { audit } from '@3jn/backend/audit';
import { emailSchema } from '@3jn/backend/validation';
import { assertHuman } from '@3jn/backend/human-check';
import { finishSignIn } from '@3jn/backend/sign-in';
import { signChallenge } from '@3jn/backend/security/totp';

const body = z.object({ email: emailSchema, password: z.string().min(1, 'Enter your password.').max(200), humanToken: z.string().max(4096).optional() });

export const POST = route(async (req) => {
  const ip = clientIp(req);
  await rateLimitIp(req, 'login-ip', 30, 15 * 60_000);
  const input = await readJson(req, body);
  await rateLimit(`login-email:${input.email}`, 8, 15 * 60_000);
  await assertHuman(req, input.humanToken);

  const db = getDb();
  const [user] = await db.select().from(schema.users).where(eq(schema.users.email, input.email)).limit(1);
  const ok = await verifyPassword(input.password, user?.passwordHash ?? (await getDummyHash()));
  if (!user || !ok) {
    await audit({ actorId: user?.id ?? null, action: 'auth.login_failed', entityType: 'user', entityId: user?.id ?? null, details: { email: input.email }, ip });
    throw new ApiError(401, 'Incorrect email or password.', 'INVALID_CREDENTIALS');
  }
  if (user.accountStatus !== 'ACTIVE') {
    throw new ApiError(403, 'This account has been suspended. Please contact support.', 'SUSPENDED');
  }

  if (user.totpEnabledAt) {
    // Password is right; the code from the authenticator app comes next.
    return json({ twoFactorRequired: true, challenge: signChallenge(user.id) });
  }
  return json({ user: await finishSignIn(req, user) });
});
