import { createHash, randomBytes } from 'node:crypto';
import { z } from 'zod';
import { and, eq, isNull } from 'drizzle-orm';
import { siteUrl } from '@3jn/shared/site';
import { getDb, schema } from '@3jn/backend/db';
import { route, json, readJson, rateLimit, rateLimitIp } from '@3jn/backend/http';
import { audit } from '@3jn/backend/audit';
import { emailEnabled, emailHtml, replyToFor, sendEmail } from '@3jn/backend/email';
import { emailSchema } from '@3jn/backend/validation';

const body = z.object({ email: emailSchema });
const VALID_MINUTES = 60;

/**
 * Emails a one-time password-reset link. Always answers the same way, so it
 * cannot be used to find out whether an email has an account.
 */
export const POST = route(async (req) => {
  rateLimitIp(req, 'pwreset-ip', 10, 60 * 60_000);
  const { email } = await readJson(req, body);
  rateLimit(`pwreset-email:${email}`, 3, 60 * 60_000);

  const db = getDb();
  const [user] = await db.select({ id: schema.users.id, name: schema.users.name, status: schema.users.accountStatus, role: schema.users.role }).from(schema.users).where(eq(schema.users.email, email)).limit(1);
  if (user && user.status === 'ACTIVE' && emailEnabled()) {
    // Only the newest link works.
    await db.update(schema.passwordResets).set({ usedAt: new Date() }).where(and(eq(schema.passwordResets.userId, user.id), isNull(schema.passwordResets.usedAt)));
    const token = randomBytes(32).toString('base64url');
    await db.insert(schema.passwordResets).values({
      id: createHash('sha256').update(token).digest('hex'),
      userId: user.id,
      expiresAt: new Date(Date.now() + VALID_MINUTES * 60_000),
    });
    const href = `${siteUrl()}/reset-password?token=${token}`;
    const text = `Hello ${user.name.split(' ')[0]},\n\nSomeone asked to reset the password of your 3JN Fund account. If it was you, choose a new password with the link below. It works once, for ${VALID_MINUTES} minutes.\n\nIf you did not ask for this, ignore this email: your password stays the same.`;
    await sendEmail({
      to: email,
      subject: 'Reset your 3JN Fund password',
      text: `${text}\n\n${href}`,
      html: emailHtml({ heading: 'Reset your password', body: text, button: { label: 'Choose a new password', href } }),
      replyTo: replyToFor(user.role),
    });
    await audit({ actorId: user.id, action: 'auth.password_reset_requested', entityType: 'user', entityId: user.id });
  }
  return json({ ok: true, emailEnabled: emailEnabled() });
});
