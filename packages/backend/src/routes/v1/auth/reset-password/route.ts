import { createHash } from 'node:crypto';
import { z } from 'zod';
import { and, eq, gt, isNull } from 'drizzle-orm';
import { getDb, schema } from '@3jn/backend/db';
import { route, json, readJson, rateLimitIp, ApiError } from '@3jn/backend/http';
import { createSession, destroyAllSessionsForUser, hashPassword, toPublicUser } from '@3jn/backend/auth';
import { audit } from '@3jn/backend/audit';
import { emit, L } from '@3jn/backend/comms';
import { passwordSchema } from '@3jn/backend/validation';

const body = z.object({ token: z.string().min(20).max(200), password: passwordSchema });

/** Sets a new password from a reset link, signs out every device, then signs this one in. */
export const POST = route(async (req) => {
  await rateLimitIp(req, 'pwreset-use-ip', 20, 60 * 60_000);
  const { token, password } = await readJson(req, body);
  const db = getDb();
  const id = createHash('sha256').update(token).digest('hex');

  // Claim the link atomically so it can only be used once.
  const [claimed] = await db
    .update(schema.passwordResets)
    .set({ usedAt: new Date() })
    .where(and(eq(schema.passwordResets.id, id), isNull(schema.passwordResets.usedAt), gt(schema.passwordResets.expiresAt, new Date())))
    .returning({ userId: schema.passwordResets.userId });
  if (!claimed) throw new ApiError(400, 'This reset link has expired or was already used. Ask for a new one.', 'INVALID_RESET_LINK');

  const [user] = await db
    .update(schema.users)
    .set({ passwordHash: await hashPassword(password), updatedAt: new Date() })
    .where(and(eq(schema.users.id, claimed.userId), eq(schema.users.accountStatus, 'ACTIVE')))
    .returning();
  if (!user) throw new ApiError(403, 'This account cannot be used. Please contact support.', 'SUSPENDED');

  await destroyAllSessionsForUser(user.id);
  // With two-step sign-in on, a reset link alone must not sign anyone in: they sign in with the new password and a code.
  if (!user.totpEnabledAt) await createSession(user.id);
  await audit({ actorId: user.id, action: 'auth.password_reset', entityType: 'user', entityId: user.id });
  await emit('security.password_reset', user.id, L('Your password was reset', 'Votre mot de passe a été réinitialisé', { es: 'Se ha restablecido su contraseña', pt: 'A sua palavra-passe foi redefinida', sw: 'Nenosiri lako limewekwa upya', ar: 'تمت إعادة تعيين كلمة المرور' }), L('Your password was reset with an emailed link and every device was signed out. If this was not you, contact support@3jncrowdfunding.com.', 'Votre mot de passe a été réinitialisé avec un lien envoyé par e-mail et tous vos appareils ont été déconnectés. Si ce n’était pas vous, contactez support@3jncrowdfunding.com.', { es: 'Su contraseña se restableció con un enlace enviado por correo y se cerró la sesión en todos sus dispositivos. Si no fue usted, escriba a support@3jncrowdfunding.com.', pt: 'A sua palavra-passe foi redefinida com um link enviado por e-mail e todos os seus dispositivos terminaram a sessão. Se não foi você, contacte support@3jncrowdfunding.com.', sw: 'Nenosiri lako limewekwa upya kwa kiungo kilichotumwa kwa barua pepe na vifaa vyako vyote vimeondolewa kwenye akaunti. Ikiwa si wewe, wasiliana na support@3jncrowdfunding.com.', ar: 'تمت إعادة تعيين كلمة المرور عبر رابط أُرسل بالبريد الإلكتروني، وتم تسجيل الخروج من جميع أجهزتك. إذا لم تكن أنت، فتواصل مع support@3jncrowdfunding.com.' }), '/dashboard/account');
  return json({ user: user.totpEnabledAt ? null : toPublicUser(user) });
});
