import { z } from 'zod';
import { route, json, readJson, rateLimitIp } from '@3jn/backend/http';
import { confirmEmail } from '@3jn/backend/email-verify';
import { audit } from '@3jn/backend/audit';

const body = z.object({ token: z.string().min(10).max(500) });

/** Confirms the email address from the link sent at sign-up. Works without being signed in. */
export const POST = route(async (req) => {
  await rateLimitIp(req, 'verify-email', 30, 60 * 60_000);
  const { token } = await readJson(req, body);
  const userId = await confirmEmail(token);
  await audit({ actorId: userId, action: 'user.email_verified', entityType: 'user', entityId: userId });
  return json({ verified: true });
});
