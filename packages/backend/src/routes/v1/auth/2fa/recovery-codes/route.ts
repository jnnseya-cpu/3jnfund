import { z } from 'zod';
import { eq } from 'drizzle-orm';
import { getDb, schema } from '@3jn/backend/db';
import { route, json, readJson, rateLimit, ApiError } from '@3jn/backend/http';
import { requireUser } from '@3jn/backend/auth';
import { audit } from '@3jn/backend/audit';
import { hashRecovery, newRecoveryCodes, spendSecondFactor } from '@3jn/backend/security/totp';

const body = z.object({ code: z.string().min(6).max(12) });

/** New recovery codes (the old ones stop working), after a current code from the app. */
export const POST = route(async (req) => {
  const user = await requireUser();
  await rateLimit(`2fa-recovery:${user.id}`, 5, 15 * 60_000);
  const { code } = await readJson(req, body);
  if (!user.totpEnabledAt) throw new ApiError(400, 'Two-step sign-in is off.', 'NOT_ON');
  if (!(await spendSecondFactor(user, code))) throw new ApiError(400, 'That code is not right. Check the time on your phone and try the newest code.', 'INVALID_CODE');
  const recoveryCodes = newRecoveryCodes();
  await getDb().update(schema.users).set({ totpRecoveryHashes: recoveryCodes.map(hashRecovery) }).where(eq(schema.users.id, user.id));
  await audit({ actorId: user.id, action: 'auth.two_step_recovery_codes', entityType: 'user', entityId: user.id });
  return json({ recoveryCodes });
});
