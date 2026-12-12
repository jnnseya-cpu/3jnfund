import { z } from 'zod';
import { eq } from 'drizzle-orm';
import { getDb, schema } from '@3jn/backend/db';
import { route, json, readJson, rateLimit, rateLimitIp, clientIp, ApiError } from '@3jn/backend/http';
import { audit } from '@3jn/backend/audit';
import { challengeStamp, readChallenge, spendSecondFactor } from '@3jn/backend/security/totp';
import { finishSignIn } from '@3jn/backend/sign-in';

const body = z.object({ challenge: z.string().min(10).max(300), code: z.string().min(6).max(12) });

/** Second sign-in step: the code from the authenticator app (or a recovery code) opens the session. */
export const POST = route(async (req) => {
  await rateLimitIp(req, '2fa-verify-ip', 30, 15 * 60_000);
  const { challenge, code } = await readJson(req, body);
  const read = readChallenge(challenge);
  if (!read) throw new ApiError(400, 'This sign-in has expired. Please enter your password again.', 'CHALLENGE_EXPIRED');
  const { userId } = read;
  // Five tries per account per 15 minutes and twenty a day: guessing a 6-digit code is hopeless at that rate.
  await rateLimit(`2fa-verify:${userId}`, 5, 15 * 60_000);
  await rateLimit(`2fa-verify-day:${userId}`, 20, 24 * 3600_000);
  const [user] = await getDb().select().from(schema.users).where(eq(schema.users.id, userId)).limit(1);
  if (!user || user.accountStatus !== 'ACTIVE') throw new ApiError(403, 'This account has been suspended. Please contact support.', 'SUSPENDED');
  // The password changed, or two-step sign-in was reset, since this challenge was issued.
  if (challengeStamp(user) !== read.stamp) throw new ApiError(400, 'This sign-in has expired. Please enter your password again.', 'CHALLENGE_EXPIRED');
  const how = await spendSecondFactor(user, code);
  if (!how) {
    await audit({ actorId: user.id, action: 'auth.two_step_failed', entityType: 'user', entityId: user.id, ip: clientIp(req) });
    throw new ApiError(401, 'That code is not right. Check the time on your phone and try the newest code.', 'INVALID_CODE');
  }
  const [fresh] = await getDb().select().from(schema.users).where(eq(schema.users.id, userId)).limit(1);
  return json({ user: await finishSignIn(req, fresh, { secondStep: how }), recoveryCodesLeft: fresh.totpRecoveryHashes?.length ?? 0 });
});
