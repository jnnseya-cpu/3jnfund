import { route, json, rateLimit, ApiError } from '@3jn/backend/http';
import { requireUser } from '@3jn/backend/auth';
import { emailEnabled } from '@3jn/backend/email';
import { sendVerificationEmail } from '@3jn/backend/email-verify';

/** Sends the confirmation link again to the signed-in person. */
export const POST = route(async () => {
  const user = await requireUser();
  if (user.emailVerifiedAt) return json({ sent: false, verified: true });
  if (!emailEnabled()) throw new ApiError(503, 'Email is not set up on this site yet.', 'EMAIL_NOT_CONFIGURED');
  await rateLimit(`verify-resend:${user.id}`, 5, 60 * 60_000);
  const sent = await sendVerificationEmail(user);
  return json({ sent, verified: false });
});
