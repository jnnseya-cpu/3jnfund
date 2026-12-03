import { z } from 'zod';
import { createHash } from 'node:crypto';
import { and, eq, sql } from 'drizzle-orm';
import { getDb, schema } from '@3jn/backend/db';
import { route, json, readJson, rateLimit, rateLimitIp, clientIp, ApiError } from '@3jn/backend/http';
import { createSession, getDummyHash, toPublicUser, verifyPassword } from '@3jn/backend/auth';
import { audit } from '@3jn/backend/audit';
import { emit, L } from '@3jn/backend/comms';
import { savedLang } from '@3jn/backend/request-lang';
import { emailSchema } from '@3jn/backend/validation';
import { assertHuman } from '@3jn/backend/human-check';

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

  // A device is a browser signature; the first sign-in from one triggers a security notice.
  const ua = req.headers.get('user-agent') ?? '';
  const device = createHash('sha256').update(ua).digest('hex').slice(0, 16);
  const [known] = await db
    .select({ id: schema.auditLogs.id })
    .from(schema.auditLogs)
    .where(and(eq(schema.auditLogs.actorId, user.id), eq(schema.auditLogs.action, 'auth.login'), sql`${schema.auditLogs.details}->>'device' = ${device}`))
    .limit(1);

  await createSession(user.id);
  // A language picked on this device becomes the account's language for emails and notices.
  const lang = savedLang(req);
  const [updated] = await db.update(schema.users).set({ lastLoginAt: new Date(), ...(lang ? { preferredLanguage: lang } : {}) }).where(eq(schema.users.id, user.id)).returning();
  await audit({ actorId: user.id, action: 'auth.login', entityType: 'user', entityId: user.id, ip, details: { device } });
  if (!known && user.lastLoginAt) {
    await emit('security.new_sign_in', user.id, L('New sign-in to your account', 'Nouvelle connexion à votre compte', { es: 'Nuevo inicio de sesión en su cuenta', pt: 'Novo início de sessão na sua conta', sw: 'Kuingia kupya kwenye akaunti yako', ar: 'تسجيل دخول جديد إلى حسابك' }), L(`Your account was signed in from a new device or browser (${describeDevice(ua)}). If this was not you, reset your password now.`, `Une connexion à votre compte a eu lieu depuis un nouvel appareil ou navigateur (${describeDevice(ua)}). Si ce n’était pas vous, réinitialisez votre mot de passe maintenant.`, { es: `Se inició sesión en su cuenta desde un dispositivo o navegador nuevo (${describeDevice(ua)}). Si no fue usted, restablezca su contraseña ahora.`, pt: `Foi iniciada sessão na sua conta a partir de um novo dispositivo ou navegador (${describeDevice(ua)}). Se não foi você, redefina a sua palavra-passe agora.`, sw: `Mtu ameingia kwenye akaunti yako kutoka kifaa au kivinjari kipya (${describeDevice(ua)}). Ikiwa si wewe, weka upya nenosiri lako sasa.`, ar: `تم تسجيل الدخول إلى حسابك من جهاز أو متصفح جديد (${describeDevice(ua)}). إذا لم تكن أنت، فأعد تعيين كلمة المرور الآن.` }), '/forgot-password');
  }
  return json({ user: toPublicUser(updated) });
});

/** "Chrome on Windows" style label from a user-agent string. */
function describeDevice(ua: string) {
  const browser = /Edg\//.test(ua) ? 'Edge' : /OPR\//.test(ua) ? 'Opera' : /Firefox\//.test(ua) ? 'Firefox' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : 'a browser';
  const os = /iPhone|iPad/.test(ua) ? 'iOS' : /Android/.test(ua) ? 'Android' : /Windows/.test(ua) ? 'Windows' : /Mac OS X/.test(ua) ? 'macOS' : /Linux/.test(ua) ? 'Linux' : 'an unknown system';
  return `${browser} on ${os}`;
}
