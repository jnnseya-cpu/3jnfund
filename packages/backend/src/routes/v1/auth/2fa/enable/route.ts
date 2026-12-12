import { z } from 'zod';
import { and, eq, isNull } from 'drizzle-orm';
import { getDb, schema } from '@3jn/backend/db';
import { route, json, readJson, rateLimit, ApiError } from '@3jn/backend/http';
import { requireUser, destroyAllSessionsForUser, createSession } from '@3jn/backend/auth';
import { audit } from '@3jn/backend/audit';
import { hashRecovery, matchCode, newRecoveryCodes, unseal } from '@3jn/backend/security/totp';
import { twoStepNotice } from '@3jn/backend/security/two-step-notice';

const body = z.object({ code: z.string().min(6).max(12) });

/** Step 2: a code from the app proves it was set up; two-step sign-in is on and the recovery codes are shown once. */
export const POST = route(async (req) => {
  const user = await requireUser();
  await rateLimit(`2fa-enable:${user.id}`, 10, 15 * 60_000);
  const { code } = await readJson(req, body);
  if (user.totpEnabledAt) throw new ApiError(409, 'Two-step sign-in is already on.', 'ALREADY_ON');
  if (!user.totpPendingEnc) throw new ApiError(400, 'Start the set-up again.', 'NO_SETUP');
  const secret = unseal(user.totpPendingEnc);
  const step = matchCode(secret, code, null);
  if (step === null) throw new ApiError(400, 'That code is not right. Check the time on your phone and try the newest code.', 'INVALID_CODE');
  const recoveryCodes = newRecoveryCodes();
  const [done] = await getDb()
    .update(schema.users)
    .set({ totpSecretEnc: user.totpPendingEnc, totpPendingEnc: null, totpEnabledAt: new Date(), totpLastStep: step, totpRecoveryHashes: recoveryCodes.map(hashRecovery), updatedAt: new Date() })
    .where(and(eq(schema.users.id, user.id), isNull(schema.users.totpEnabledAt)))
    .returning({ id: schema.users.id });
  if (!done) throw new ApiError(409, 'Two-step sign-in is already on.', 'ALREADY_ON');
  // Anyone else signed in to this account (perhaps the reason it is being secured) is signed out.
  await destroyAllSessionsForUser(user.id);
  await createSession(user.id);
  await audit({ actorId: user.id, action: 'auth.two_step_on', entityType: 'user', entityId: user.id });
  await twoStepNotice(user.id, true);
  return json({ recoveryCodes });
});
