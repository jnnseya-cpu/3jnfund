import { z } from 'zod';
import { eq } from 'drizzle-orm';
import { getDb, schema } from '@3jn/backend/db';
import { route, json, readJson, rateLimit, ApiError } from '@3jn/backend/http';
import { requireUser, verifyPassword } from '@3jn/backend/auth';
import { audit } from '@3jn/backend/audit';
import { spendSecondFactor } from '@3jn/backend/security/totp';
import { twoStepNotice } from '@3jn/backend/security/two-step-notice';

const body = z.object({ password: z.string().min(1, 'Enter your password.').max(200), code: z.string().min(6).max(12) });

/** Turns two-step sign-in off: needs both the password and a current code (or a recovery code). */
export const POST = route(async (req) => {
  const user = await requireUser();
  await rateLimit(`2fa-disable:${user.id}`, 5, 15 * 60_000);
  const { password, code } = await readJson(req, body);
  if (!user.totpEnabledAt) return json({ ok: true });
  if (!(await verifyPassword(password, user.passwordHash))) throw new ApiError(400, 'Your password is incorrect.', 'INVALID_PASSWORD');
  if (!(await spendSecondFactor(user, code))) throw new ApiError(400, 'That code is not right. Check the time on your phone and try the newest code.', 'INVALID_CODE');
  await getDb()
    .update(schema.users)
    .set({ totpSecretEnc: null, totpPendingEnc: null, totpEnabledAt: null, totpLastStep: null, totpRecoveryHashes: null, updatedAt: new Date() })
    .where(eq(schema.users.id, user.id));
  await audit({ actorId: user.id, action: 'auth.two_step_off', entityType: 'user', entityId: user.id });
  await twoStepNotice(user.id, false);
  return json({ ok: true });
});
