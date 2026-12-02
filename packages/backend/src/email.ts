import 'server-only';
import { appendFileSync } from 'node:fs';
import { contactEmail, siteUrl } from '@3jn/shared/site';

/**
 * Transactional email through your own mail server (SMTP).
 *
 * Settings:
 *   SMTP_HOST        e.g. mail.3jncrowdfunding.com or smtp.gmail.com — turns email on
 *   SMTP_PORT        465 (SSL) or 587 (STARTTLS); default 587
 *   SMTP_USER        the mailbox login, e.g. no-reply@3jncrowdfunding.com
 *   SMTP_PASSWORD    its password (or app password)
 *   SMTP_SECURE      optional: true/false; default true on port 465, otherwise STARTTLS
 *   EMAIL_FROM       sender, e.g. "3JN Fund <no-reply@3jncrowdfunding.com>"; defaults to SMTP_USER
 *   EMAIL_REPLY_TO   optional: one reply address for every email (by default replies go to
 *                    investors@ for investors, founders@ for founders, support@ otherwise)
 *   RESEND_API_KEY   alternative to SMTP (used only when SMTP_HOST is not set)
 *   EMAIL_OUTBOX_FILE  tests only: write emails to this file instead of sending
 *
 * Without SMTP settings nothing is sent and in-app notifications still work.
 */
const smtpConfigured = () => Boolean(process.env.SMTP_HOST);
export const emailProvider = () =>
  process.env.EMAIL_OUTBOX_FILE ? 'outbox' : smtpConfigured() ? 'smtp' : process.env.RESEND_API_KEY ? 'resend' : null;
export const emailEnabled = () => emailProvider() !== null;

let transport: { key: string; t: import('nodemailer').Transporter } | null = null;
/** One reusable connection per set of SMTP settings (a changed password gets a new one). */
async function smtp() {
  const port = Number(process.env.SMTP_PORT || 587);
  const secure = process.env.SMTP_SECURE ? process.env.SMTP_SECURE === 'true' : port === 465;
  const key = [process.env.SMTP_HOST, port, secure, process.env.SMTP_USER, process.env.SMTP_PASSWORD].join('|');
  if (transport?.key === key) return transport.t;
  const nodemailer = (await import('nodemailer')).default;
  const t = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port,
    secure,
    ...(process.env.SMTP_USER ? { auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD ?? '' } } : {}),
    connectionTimeout: 15_000,
    greetingTimeout: 15_000,
    socketTimeout: 30_000,
  });
  transport = { key, t };
  return t;
}

const FROM = () => process.env.EMAIL_FROM || (process.env.SMTP_USER?.includes('@') ? `3JN Fund <${process.env.SMTP_USER}>` : '3JN Fund <no-reply@3jncrowdfunding.com>');

export type Email = { to: string; subject: string; text: string; html?: string; replyTo?: string };

/** Where replies from a user with this role should go. */
export const replyToFor = (role?: string | null) =>
  process.env.EMAIL_REPLY_TO || contactEmail(role === 'INVESTOR' ? 'investors' : role === 'PROJECT_OWNER' ? 'founders' : 'support');

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/** A plain, branded HTML version of a short message with an optional button. */
export function emailHtml(opts: { heading: string; body: string; button?: { label: string; href: string }; footer?: string; lang?: string }) {
  const paras = opts.body.split(/\n{2,}/).map((p) => `<p style="margin:0 0 16px;line-height:1.55">${esc(p).replace(/\n/g, '<br>')}</p>`).join('');
  const button = opts.button
    ? `<p style="margin:24px 0"><a href="${esc(opts.button.href)}" style="background:#14603a;color:#ffffff;text-decoration:none;font-weight:700;padding:12px 22px;border-radius:999px;display:inline-block">${esc(opts.button.label)}</a></p>`
    : '';
  const lang = opts.lang && /^[a-z]{2}$/.test(opts.lang) ? opts.lang : 'en';
  return `<!doctype html><html lang="${lang}" dir="${lang === 'ar' ? 'rtl' : 'ltr'}"><body style="margin:0;background:#f4f6fb;font-family:Inter,Segoe UI,Arial,sans-serif;color:#0e1530">
<div style="max-width:560px;margin:0 auto;padding:32px 20px">
<p style="margin:0 0 24px"><img src="${esc(siteUrl())}/brand/3jn-fund-logo.png" width="180" alt="3JN Fund" style="display:block;height:auto;border:0"></p>
<div style="background:#fff;border-radius:16px;padding:28px">
<h1 style="font-size:20px;margin:0 0 16px">${esc(opts.heading)}</h1>${paras}${button}
</div>
<p style="font-size:12px;color:#5b6b8c;margin:20px 4px 0;line-height:1.5">${esc(opts.footer ?? 'You receive this email because you have an account on 3JN Fund.')} <a href="${esc(siteUrl())}" style="color:#5b6b8c">${esc(siteUrl().replace(/^https?:\/\//, ''))}</a></p>
</div></body></html>`;
}

/** Sends one email. Returns true when it was accepted. Never throws: email must not break the request. */
export async function sendEmail(msg: Email): Promise<boolean> {
  const outbox = process.env.EMAIL_OUTBOX_FILE;
  if (outbox) {
    appendFileSync(outbox, JSON.stringify({ ...msg, from: FROM(), at: new Date().toISOString() }) + '\n');
    return true;
  }
  const replyTo = msg.replyTo ?? replyToFor(null);
  if (smtpConfigured()) {
    try {
      await (await smtp()).sendMail({ from: FROM(), to: msg.to, subject: msg.subject, text: msg.text, html: msg.html, replyTo });
      return true;
    } catch (e) {
      console.error('[email] SMTP send failed:', e instanceof Error ? e.message : e);
      return false;
    }
  }
  const key = process.env.RESEND_API_KEY;
  if (!key) return false;
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
      body: JSON.stringify({ from: FROM(), to: [msg.to], subject: msg.subject, text: msg.text, html: msg.html, reply_to: replyTo }),
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) {
      console.error(`[email] Resend refused the email (${res.status}): ${(await res.text()).slice(0, 300)}`);
      return false;
    }
    return true;
  } catch (e) {
    console.error('[email] could not send', e instanceof Error ? e.message : e);
    return false;
  }
}

/** Checks the SMTP login without sending anything (admin "test connection"). */
export async function verifySmtp(): Promise<{ ok: boolean; error?: string }> {
  if (!smtpConfigured()) return { ok: false, error: 'SMTP_HOST is not set.' };
  try {
    await (await smtp()).verify();
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}
