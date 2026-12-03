import { route, json } from '@3jn/backend/http';
import { hasStaffRole, requireUser } from '@3jn/backend/auth';
import { staffTwoFactorRequired } from '@3jn/backend/security/totp';

/** Two-step sign-in status for the signed-in person. */
export const GET = route(async () => {
  const user = await requireUser();
  return json({
    enabled: !!user.totpEnabledAt,
    enabledAt: user.totpEnabledAt?.toISOString() ?? null,
    recoveryCodesLeft: user.totpRecoveryHashes?.length ?? 0,
    required: hasStaffRole(user) && staffTwoFactorRequired(),
  });
});
