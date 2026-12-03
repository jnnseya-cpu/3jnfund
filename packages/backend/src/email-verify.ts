import 'server-only';
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { siteUrl } from '@3jn/shared/site';
import { isLang, type Lang } from '@3jn/shared/i18n';
import { getDb, schema } from './db';
import { ApiError } from './http';
import { emailEnabled, emailHtml, replyToFor, sendEmail } from './email';

/**
 * Email verification: after signing up, the person confirms they own the address with a link. Founders need it to
 * submit a raise and investors to invest. It applies only when the site can send email.
 * The link is signed (no table): it names the user, the address and an expiry, so it stops working if the address
 * changes.
 */
const VALID_DAYS = 7;
const key = () => process.env.SESSION_SECRET || createHash('sha256').update(`email-verify|${process.env.DATABASE_URL ?? ''}`).digest('hex');
const sign = (payload: string) => createHmac('sha256', key()).update(payload).digest('base64url');

export function verificationToken(userId: string, email: string, now = Date.now()) {
  const exp = Math.floor(now / 1000) + VALID_DAYS * 86400;
  const body = Buffer.from(`${userId}.${exp}`).toString('base64url');
  return `${body}.${sign(`${userId}|${email.toLowerCase()}|${exp}`)}`;
}

type VerifyEmail = { subject: string; heading: string; text: string; button: string; footer?: string };
const WORDS: Record<Lang, (first: string) => VerifyEmail> = {
  en: (f) => ({ subject: 'Confirm your email for 3JN Fund', heading: 'Confirm your email', text: `Hello ${f},\n\nPlease confirm this is your email address. You need this to submit a raise or to invest. The link works for ${VALID_DAYS} days.\n\nIf you did not create a 3JN Fund account, ignore this email.`, button: 'Confirm my email' }),
  fr: (f) => ({ subject: 'Confirmez votre e-mail pour 3JN Fund', heading: 'Confirmez votre e-mail', text: `Bonjour ${f},\n\nVeuillez confirmer que cette adresse e-mail est bien la vôtre. C’est nécessaire pour soumettre une levée de fonds ou pour investir. Le lien est valable ${VALID_DAYS} jours.\n\nSi vous n’avez pas créé de compte 3JN Fund, ignorez cet e-mail.`, button: 'Confirmer mon e-mail', footer: 'Vous recevez cet e-mail parce que vous avez un compte sur 3JN Fund.' }),
  es: (f) => ({ subject: 'Confirme su correo para 3JN Fund', heading: 'Confirme su correo', text: `Hola, ${f}:\n\nConfirme que esta dirección de correo es suya. Lo necesita para presentar una ronda o para invertir. El enlace funciona durante ${VALID_DAYS} días.\n\nSi no ha creado una cuenta en 3JN Fund, ignore este correo.`, button: 'Confirmar mi correo', footer: 'Recibe este correo porque tiene una cuenta en 3JN Fund.' }),
  pt: (f) => ({ subject: 'Confirme o seu e-mail para a 3JN Fund', heading: 'Confirme o seu e-mail', text: `Olá, ${f},\n\nConfirme que este endereço de e-mail é seu. Precisa disto para submeter uma captação ou para investir. O link funciona durante ${VALID_DAYS} dias.\n\nSe não criou uma conta na 3JN Fund, ignore este e-mail.`, button: 'Confirmar o meu e-mail', footer: 'Recebe este e-mail porque tem uma conta na 3JN Fund.' }),
  sw: (f) => ({ subject: 'Thibitisha barua pepe yako kwa 3JN Fund', heading: 'Thibitisha barua pepe yako', text: `Habari ${f},\n\nTafadhali thibitisha kuwa anwani hii ya barua pepe ni yako. Unahitaji hili ili kuwasilisha uchangishaji au kuwekeza. Kiungo kinafanya kazi kwa siku ${VALID_DAYS}.\n\nIkiwa hukufungua akaunti ya 3JN Fund, puuza barua pepe hii.`, button: 'Thibitisha barua pepe yangu', footer: 'Unapokea barua pepe hii kwa sababu una akaunti kwenye 3JN Fund.' }),
  ar: (f) => ({ subject: 'أكّد بريدك الإلكتروني لـ 3JN Fund', heading: 'أكّد بريدك الإلكتروني', text: `مرحبًا ${f}،\n\nيُرجى تأكيد أن هذا العنوان هو بريدك الإلكتروني. تحتاج إلى ذلك لتقديم حملة تمويل أو للاستثمار. يعمل الرابط لمدة ${VALID_DAYS} أيام.\n\nإذا لم تنشئ حسابًا على 3JN Fund، فتجاهل هذه الرسالة.`, button: 'تأكيد بريدي الإلكتروني', footer: 'تتلقى هذه الرسالة لأن لديك حسابًا على 3JN Fund.' }),
};

/** Sends (or sends again) the confirmation link. Returns false when the site cannot send email. */
export async function sendVerificationEmail(user: { id: string; email: string; name: string; role: string; preferredLanguage: string | null }) {
  if (!emailEnabled()) return false;
  const href = `${siteUrl()}/verify-email?token=${verificationToken(user.id, user.email)}`;
  const m = WORDS[isLang(user.preferredLanguage) ? user.preferredLanguage : 'en'](user.name.split(' ')[0] || user.name);
  return sendEmail({
    to: user.email,
    subject: m.subject,
    text: `${m.text}\n\n${href}`,
    html: emailHtml({ heading: m.heading, body: m.text, button: { label: m.button, href }, footer: m.footer, lang: user.preferredLanguage ?? 'en' }),
    replyTo: replyToFor(user.role),
  });
}

/** Confirms the address from the link. Safe to open more than once. */
export async function confirmEmail(token: string) {
  const bad = () => new ApiError(400, 'This confirmation link is not valid or has expired. Send a new one from your dashboard.', 'BAD_TOKEN');
  const [body, sig] = token.split('.');
  if (!body || !sig) throw bad();
  const [userId, expRaw] = Buffer.from(body, 'base64url').toString().split('.');
  const exp = Number(expRaw);
  if (!userId || !/^[0-9a-f-]{36}$/i.test(userId) || !exp || exp * 1000 < Date.now()) throw bad();
  const db = getDb();
  const [user] = await db.select().from(schema.users).where(eq(schema.users.id, userId));
  if (!user) throw bad();
  const expected = Buffer.from(sign(`${user.id}|${user.email.toLowerCase()}|${exp}`));
  const given = Buffer.from(sig);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) throw bad();
  if (!user.emailVerifiedAt) await db.update(schema.users).set({ emailVerifiedAt: new Date(), updatedAt: new Date() }).where(eq(schema.users.id, user.id));
  return user.id;
}

/** True when the address is confirmed, or when the site cannot send email (so nobody is stuck). */
export const emailConfirmed = (u: { emailVerifiedAt: Date | null }) => Boolean(u.emailVerifiedAt) || !emailEnabled();

/** Refuses an action until the person has confirmed their email address. */
export async function assertEmailConfirmed(userId: string, action: 'submit' | 'invest') {
  if (!emailEnabled()) return;
  const [u] = await getDb().select({ at: schema.users.emailVerifiedAt }).from(schema.users).where(eq(schema.users.id, userId));
  if (u?.at) return;
  throw new ApiError(
    403,
    action === 'submit'
      ? 'Please confirm your email address before submitting your raise. We sent you a link; you can send it again from your dashboard.'
      : 'Please confirm your email address before investing. We sent you a link; you can send it again from your dashboard.',
    'EMAIL_NOT_VERIFIED'
  );
}
