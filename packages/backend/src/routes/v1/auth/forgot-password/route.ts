import { background } from '@3jn/backend/context';
import { createHash, randomBytes } from 'node:crypto';
import { z } from 'zod';
import { and, eq, isNull } from 'drizzle-orm';
import { siteUrl } from '@3jn/shared/site';
import { getDb, schema } from '@3jn/backend/db';
import { route, json, readJson, rateLimit, rateLimitIp } from '@3jn/backend/http';
import { audit } from '@3jn/backend/audit';
import { emailEnabled, emailHtml, replyToFor, sendEmail } from '@3jn/backend/email';
import { emailSchema } from '@3jn/backend/validation';
import { isLang, type Lang } from '@3jn/shared/i18n';
import { assertHuman } from '@3jn/backend/human-check';

const body = z.object({ email: emailSchema, humanToken: z.string().max(4096).optional() });
const VALID_MINUTES = 60;

type ResetEmail = { text: string; subject: string; heading: string; button: string; footer?: string };
/** The password-reset email in each language (footers match EMAIL_WORDS in comms.ts). */
const RESET_EMAIL: Record<Lang, (first: string) => ResetEmail> = {
  en: (first) => ({
    text: `Hello ${first},\n\nSomeone asked to reset the password of your 3JN Fund account. If it was you, choose a new password with the link below. It works once, for ${VALID_MINUTES} minutes.\n\nIf you did not ask for this, ignore this email: your password stays the same.`,
    subject: 'Reset your 3JN Fund password',
    heading: 'Reset your password',
    button: 'Choose a new password',
    footer: undefined,
  }),
  fr: (first) => ({
    text: `Bonjour ${first},\n\nQuelqu’un a demandé à réinitialiser le mot de passe de votre compte 3JN Fund. Si c’était vous, choisissez un nouveau mot de passe avec le lien ci-dessous. Il fonctionne une seule fois, pendant ${VALID_MINUTES} minutes.\n\nSi vous n’avez rien demandé, ignorez cet e-mail : votre mot de passe reste le même.`,
    subject: 'Réinitialisez votre mot de passe 3JN Fund',
    heading: 'Réinitialiser votre mot de passe',
    button: 'Choisir un nouveau mot de passe',
    footer: 'Vous recevez cet e-mail parce que vous avez un compte sur 3JN Fund.',
  }),
  es: (first) => ({
    text: `Hola, ${first}:\n\nAlguien ha solicitado restablecer la contraseña de su cuenta de 3JN Fund. Si fue usted, elija una nueva contraseña con el enlace de abajo. Funciona una sola vez, durante ${VALID_MINUTES} minutos.\n\nSi no lo ha solicitado, ignore este correo: su contraseña no cambia.`,
    subject: 'Restablezca su contraseña de 3JN Fund',
    heading: 'Restablecer su contraseña',
    button: 'Elegir una nueva contraseña',
    footer: 'Recibe este correo porque tiene una cuenta en 3JN Fund.',
  }),
  pt: (first) => ({
    text: `Olá, ${first},\n\nAlguém pediu para redefinir a palavra-passe da sua conta 3JN Fund. Se foi você, escolha uma nova palavra-passe com o link abaixo. Funciona uma única vez, durante ${VALID_MINUTES} minutos.\n\nSe não pediu nada, ignore este e-mail: a sua palavra-passe continua a mesma.`,
    subject: 'Redefina a sua palavra-passe 3JN Fund',
    heading: 'Redefinir a sua palavra-passe',
    button: 'Escolher uma nova palavra-passe',
    footer: 'Recebe este e-mail porque tem uma conta na 3JN Fund.',
  }),
  sw: (first) => ({
    text: `Habari ${first},\n\nMtu ameomba kuweka upya nenosiri la akaunti yako ya 3JN Fund. Ikiwa ni wewe, chagua nenosiri jipya kwa kiungo kilicho hapa chini. Kinafanya kazi mara moja tu, kwa dakika ${VALID_MINUTES}.\n\nIkiwa hukuomba hivi, puuza barua pepe hii: nenosiri lako halitabadilika.`,
    subject: 'Weka upya nenosiri lako la 3JN Fund',
    heading: 'Weka upya nenosiri lako',
    button: 'Chagua nenosiri jipya',
    footer: 'Unapokea barua pepe hii kwa sababu una akaunti kwenye 3JN Fund.',
  }),
  ar: (first) => ({
    text: `مرحبًا ${first}،\n\nطلب شخص ما إعادة تعيين كلمة مرور حسابك على 3JN Fund. إذا كنت أنت، فاختر كلمة مرور جديدة عبر الرابط أدناه. يعمل الرابط مرة واحدة فقط، لمدة ${VALID_MINUTES} دقيقة.\n\nإذا لم تطلب ذلك، فتجاهل هذه الرسالة: ستبقى كلمة المرور كما هي.`,
    subject: 'أعد تعيين كلمة مرور 3JN Fund',
    heading: 'إعادة تعيين كلمة المرور',
    button: 'اختر كلمة مرور جديدة',
    footer: 'تتلقى هذه الرسالة لأن لديك حسابًا على 3JN Fund.',
  }),
};

/**
 * Emails a one-time password-reset link. Always answers the same way, so it
 * cannot be used to find out whether an email has an account.
 */
export const POST = route(async (req) => {
  await rateLimitIp(req, 'pwreset-ip', 10, 60 * 60_000);
  const { email, humanToken } = await readJson(req, body);
  await assertHuman(req, humanToken);
  await rateLimit(`pwreset-email:${email}`, 3, 60 * 60_000);

  // The answer and its timing are the same whether or not the account exists: the work happens after replying.
  background(() => sendResetLink(email), 'password-reset');
  return json({ ok: true, emailEnabled: emailEnabled() });
});

async function sendResetLink(email: string) {
  const db = getDb();
  const [user] = await db.select({ id: schema.users.id, name: schema.users.name, status: schema.users.accountStatus, role: schema.users.role, lang: schema.users.preferredLanguage }).from(schema.users).where(eq(schema.users.email, email)).limit(1);
  if (user && user.status === 'ACTIVE' && emailEnabled()) {
    // Only the newest link works.
    await db.update(schema.passwordResets).set({ usedAt: new Date() }).where(and(eq(schema.passwordResets.userId, user.id), isNull(schema.passwordResets.usedAt)));
    const token = randomBytes(32).toString('base64url');
    await db.insert(schema.passwordResets).values({
      id: createHash('sha256').update(token).digest('hex'),
      userId: user.id,
      expiresAt: new Date(Date.now() + VALID_MINUTES * 60_000),
    });
    // In the fragment (#), which browsers never send to any server or analytics tag.
    const href = `${siteUrl()}/reset-password#token=${token}`;
    const first = user.name.split(' ')[0];
    const m = RESET_EMAIL[isLang(user.lang) ? user.lang : 'en'](first);
    await sendEmail({
      to: email,
      subject: m.subject,
      text: `${m.text}\n\n${href}`,
      html: emailHtml({ heading: m.heading, body: m.text, button: { label: m.button, href }, footer: m.footer, lang: user.lang }),
      replyTo: replyToFor(user.role),
    });
    await audit({ actorId: user.id, action: 'auth.password_reset_requested', entityType: 'user', entityId: user.id });
  }
}
