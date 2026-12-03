import 'server-only';
import { createHash } from 'node:crypto';
import { and, eq, sql } from 'drizzle-orm';
import { getDb, schema } from './db';
import type { UserRow } from './db/schema';
import { createSession, toPublicUser } from './auth';
import { audit } from './audit';
import { emit, L } from './comms';
import { savedLang } from './request-lang';
import { clientIp } from './http';

/** Opens a session once every sign-in step has passed, and warns the person about a new device. */
export async function finishSignIn(req: Request, user: UserRow, details: Record<string, unknown> = {}) {
  const db = getDb();
  const ip = clientIp(req);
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
  await audit({ actorId: user.id, action: 'auth.login', entityType: 'user', entityId: user.id, ip, details: { device, ...details } });
  if (!known && user.lastLoginAt) {
    await emit('security.new_sign_in', user.id, L('New sign-in to your account', 'Nouvelle connexion à votre compte', { es: 'Nuevo inicio de sesión en su cuenta', pt: 'Novo início de sessão na sua conta', sw: 'Kuingia kupya kwenye akaunti yako', ar: 'تسجيل دخول جديد إلى حسابك' }), L(`Your account was signed in from a new device or browser (${describeDevice(ua)}). If this was not you, reset your password now.`, `Une connexion à votre compte a eu lieu depuis un nouvel appareil ou navigateur (${describeDevice(ua)}). Si ce n’était pas vous, réinitialisez votre mot de passe maintenant.`, { es: `Se inició sesión en su cuenta desde un dispositivo o navegador nuevo (${describeDevice(ua)}). Si no fue usted, restablezca su contraseña ahora.`, pt: `Foi iniciada sessão na sua conta a partir de um novo dispositivo ou navegador (${describeDevice(ua)}). Se não foi você, redefina a sua palavra-passe agora.`, sw: `Mtu ameingia kwenye akaunti yako kutoka kifaa au kivinjari kipya (${describeDevice(ua)}). Ikiwa si wewe, weka upya nenosiri lako sasa.`, ar: `تم تسجيل الدخول إلى حسابك من جهاز أو متصفح جديد (${describeDevice(ua)}). إذا لم تكن أنت، فأعد تعيين كلمة المرور الآن.` }), '/forgot-password');
  }
  return toPublicUser(updated);
}

/** "Chrome on Windows" style label from a user-agent string. */
function describeDevice(ua: string) {
  const browser = /Edg\//.test(ua) ? 'Edge' : /OPR\//.test(ua) ? 'Opera' : /Firefox\//.test(ua) ? 'Firefox' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : 'a browser';
  const os = /iPhone|iPad/.test(ua) ? 'iOS' : /Android/.test(ua) ? 'Android' : /Windows/.test(ua) ? 'Windows' : /Mac OS X/.test(ua) ? 'macOS' : /Linux/.test(ua) ? 'Linux' : 'an unknown system';
  return `${browser} on ${os}`;
}
