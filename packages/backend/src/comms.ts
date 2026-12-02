import 'server-only';
import { eq, inArray } from 'drizzle-orm';
import { siteUrl } from '@3jn/shared/site';
import { isLang, type Lang } from '@3jn/shared/i18n';
import { channelsFor, eventDef, type Channel, type NotificationPrefs } from '@3jn/shared/comms';
import { getDb, schema } from './db';
import { background } from './context';
import { emailEnabled, emailHtml, emailProvider, replyToFor, sendEmail } from './email';

/**
 * Communication engine. Every message is an event from the catalogue
 * (packages/shared/src/comms.ts), fanned out to its channels:
 *   in-app    always, written immediately
 *   email     your SMTP server (see email.ts)
 *   sms       Twilio: TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_FROM
 *   whatsapp  Twilio: same account, TWILIO_WHATSAPP_FROM (opt-in per user)
 *   push      not connected yet: attempts are logged only
 * When a channel's provider is not set up, the attempt is recorded as
 * "sandbox", so every flow can be tested before going live.
 * Every attempt is logged in comm_deliveries.
 */

const twilioReady = () => Boolean(process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN);
export function channelStatus(): Record<Channel, { wired: boolean; provider: string }> {
  return {
    inapp: { wired: true, provider: 'database' },
    email: { wired: emailEnabled() && emailProvider() !== 'outbox', provider: emailProvider() ?? 'not set up' },
    sms: { wired: twilioReady() && Boolean(process.env.TWILIO_FROM), provider: twilioReady() ? 'twilio' : 'not set up' },
    whatsapp: { wired: twilioReady() && Boolean(process.env.TWILIO_WHATSAPP_FROM), provider: twilioReady() ? 'twilio' : 'not set up' },
    push: { wired: false, provider: 'not set up' },
  };
}

/**
 * Message text: plain English, or one text per language with L(en, fr, { es, pt, sw, ar }).
 * Each person receives it in the language on their account (in-app, email, SMS, WhatsApp);
 * a language without a text falls back to English.
 */
type Others = Partial<Record<Exclude<Lang, 'en' | 'fr'>, string>>;
export type Text = string | ({ en: string; fr: string } & Others);
export const L = (en: string, fr: string, others: Others = {}): Text => ({ en, fr, ...others });
export const pick = (text: Text, lang: Lang) => (typeof text === 'string' ? text : (text as Record<string, string | undefined>)[lang] ?? text.en);
const langOf = (v: unknown): Lang => (isLang(v) ? v : 'en');

type EmailWords = { hello: (n: string) => string; open: string; footer: string };
const EMAIL_WORDS: Record<Lang, EmailWords> = {
  en: { hello: (n) => `Hello ${n},`, open: 'Open 3JN Fund', footer: 'You receive this email because you have an account on 3JN Fund.' },
  fr: { hello: (n) => `Bonjour ${n},`, open: 'Ouvrir 3JN Fund', footer: 'Vous recevez cet e-mail parce que vous avez un compte sur 3JN Fund.' },
  es: { hello: (n) => `Hola, ${n}:`, open: 'Abrir 3JN Fund', footer: 'Recibe este correo porque tiene una cuenta en 3JN Fund.' },
  pt: { hello: (n) => `Olá, ${n},`, open: 'Abrir a 3JN Fund', footer: 'Recebe este e-mail porque tem uma conta na 3JN Fund.' },
  sw: { hello: (n) => `Habari ${n},`, open: 'Fungua 3JN Fund', footer: 'Unapokea barua pepe hii kwa sababu una akaunti kwenye 3JN Fund.' },
  ar: { hello: (n) => `مرحبًا ${n}،`, open: 'افتح 3JN Fund', footer: 'تتلقى هذه الرسالة لأن لديك حسابًا على 3JN Fund.' },
};

const maskEmail = (e: string) => e.replace(/^(.)[^@]*(@.*)$/, '$1***$2');
const maskPhone = (p: string) => (p.length > 4 ? `${p.slice(0, 3)} ••• ${p.slice(-4)}` : '•••');
/** E.164 for SMS/WhatsApp: keeps + and digits. */
const e164 = (p: string) => {
  const d = p.replace(/[^\d+]/g, '');
  return d.startsWith('+') ? d : d.startsWith('00') ? `+${d.slice(2)}` : null;
};

type Recipient = { id: string; email: string; name: string; role: string; phone: string | null; notificationPrefs: unknown; preferredLanguage: string };
type Delivery = { status: 'sent' | 'delivered' | 'sandbox' | 'opted_out' | 'skipped' | 'failed'; provider?: string; recipient?: string; error?: string };

async function log(key: string, channel: Channel, userId: string, subject: string, d: Delivery, isTest: boolean) {
  try {
    await getDb().insert(schema.commDeliveries).values({
      eventKey: key,
      channel,
      userId,
      subject: subject.slice(0, 300),
      status: d.status,
      provider: d.provider ?? null,
      recipient: d.recipient?.slice(0, 200) ?? null,
      error: d.error?.slice(0, 500) ?? null,
      isTest,
    });
  } catch (e) {
    console.error('[comms] could not log delivery', e);
  }
}

async function twilioSend(to: string, body: string, from: string): Promise<Delivery> {
  const sid = process.env.TWILIO_ACCOUNT_SID!;
  try {
    const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
      method: 'POST',
      headers: {
        authorization: `Basic ${Buffer.from(`${sid}:${process.env.TWILIO_AUTH_TOKEN}`).toString('base64')}`,
        'content-type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({ To: to, From: from, Body: body }),
      signal: AbortSignal.timeout(15_000),
    });
    if (res.ok) return { status: 'sent', provider: 'twilio' };
    const err = (await res.json().catch(() => ({}))) as { message?: string };
    return { status: 'failed', provider: 'twilio', error: err.message ?? `HTTP ${res.status}` };
  } catch (e) {
    return { status: 'failed', provider: 'twilio', error: e instanceof Error ? e.message : String(e) };
  }
}

async function deliver(channel: Channel, u: Recipient, title: string, body: string, href: string): Promise<Delivery> {
  const short = `3JN Fund: ${title}. ${body}`.slice(0, 300) + ` ${href}`;
  switch (channel) {
    case 'email': {
      if (!emailEnabled()) return { status: 'sandbox', provider: 'none', recipient: maskEmail(u.email) };
      const w = EMAIL_WORDS[langOf(u.preferredLanguage)];
      const greeting = `${w.hello(u.name.split(' ')[0])}\n\n${body}`;
      const ok = await sendEmail({
        to: u.email,
        subject: `${title} | 3JN Fund`,
        text: `${greeting}\n\n${w.open}: ${href}`,
        html: emailHtml({ heading: title, body: greeting, button: { label: w.open, href }, footer: w.footer, lang: langOf(u.preferredLanguage) }),
        replyTo: replyToFor(u.role),
      });
      return { status: ok ? 'sent' : 'failed', provider: emailProvider() ?? 'none', recipient: maskEmail(u.email), ...(ok ? {} : { error: 'The mail server did not accept the message (see logs).' }) };
    }
    case 'sms':
    case 'whatsapp': {
      const to = u.phone ? e164(u.phone) : null;
      if (!to) return { status: 'skipped', error: 'No phone number in international format (+...) on the account.' };
      const from = channel === 'sms' ? process.env.TWILIO_FROM : process.env.TWILIO_WHATSAPP_FROM;
      if (!twilioReady() || !from) return { status: 'sandbox', provider: 'none', recipient: maskPhone(to) };
      const d = await twilioSend(channel === 'whatsapp' ? `whatsapp:${to}` : to, short, channel === 'whatsapp' ? `whatsapp:${from.replace(/^whatsapp:/, '')}` : from);
      return { ...d, recipient: maskPhone(to) };
    }
    case 'push':
      return { status: 'sandbox', provider: 'none', recipient: 'browser' };
    default:
      return { status: 'skipped' };
  }
}

/**
 * Sends one event to one user on every channel it is configured for.
 * The in-app notice is written before this returns; other channels are
 * delivered in the background so the request is not slowed down.
 */
export async function emit(key: string, userId: string, titleText: Text, descriptionText: Text = '', link?: string, opts: { test?: boolean } = {}) {
  const ev = eventDef(key);
  if (!ev) {
    console.error(`[comms] unknown event "${key}"`);
    return;
  }
  const db = getDb();
  const [who] = await db.select({ lang: schema.users.preferredLanguage }).from(schema.users).where(eq(schema.users.id, userId));
  const lang = langOf(who?.lang);
  const title = pick(titleText, lang);
  const description = pick(descriptionText, lang);
  try {
    await db.insert(schema.notifications).values({ userId, title, description, link: link ?? null });
    await log(key, 'inapp', userId, title, { status: 'delivered', provider: 'database' }, Boolean(opts.test));
  } catch (e) {
    console.error('[comms] in-app notice failed', e);
  }
  const outbound = ev.channels.filter((c) => c !== 'inapp');
  if (!outbound.length) return;
  const run = async () => {
    const [u] = await db
      .select({ id: schema.users.id, email: schema.users.email, name: schema.users.name, role: schema.users.role, phone: schema.users.phone, notificationPrefs: schema.users.notificationPrefs, preferredLanguage: schema.users.preferredLanguage })
      .from(schema.users)
      .where(eq(schema.users.id, userId));
    if (!u) return;
    const href = link ? `${siteUrl()}${link.startsWith('/') ? link : `/${link}`}` : `${siteUrl()}/dashboard`;
    const body = description || title;
    for (const { channel, optedOut } of channelsFor(ev, u.notificationPrefs as NotificationPrefs)) {
      if (channel === 'inapp') continue;
      const d: Delivery = optedOut && !opts.test ? { status: 'opted_out' } : await deliver(channel, u, title, body, href);
      await log(key, channel, userId, title, d, Boolean(opts.test));
    }
  };
  if (opts.test) await run();
  else background(run, 'comms');
}

/** The same event to every staff member with one of these roles. */
export async function emitToStaff(key: string, title: Text, description: Text, link: string, roles: string[] = ['ADMIN', 'SUPER_ADMIN', 'COMPLIANCE_OFFICER']) {
  const staff = await getDb()
    .select({ id: schema.users.id })
    .from(schema.users)
    .where(inArray(schema.users.role, roles as (typeof schema.users.role.enumValues)[number][]));
  for (const s of staff) await emit(key, s.id, title, description, link);
}
