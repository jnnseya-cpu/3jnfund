import 'server-only';
import { appendFileSync } from 'node:fs';
import { contactEmail, siteUrl } from '@3jn/shared/site';

/**
 * Transactional email through Resend (https://resend.com), over its HTTP API.
 *
 * Settings:
 *   RESEND_API_KEY   turns email on
 *   EMAIL_FROM       sender, e.g. "3JN Fund <no-reply@3jncrowdfunding.com>" (the domain must be verified in Resend)
 *   EMAIL_REPLY_TO   optional: one reply address for every email (by default replies go to
 *                    investors@ for investors, founders@ for founders, support@ otherwise)
 *   EMAIL_OUTBOX_FILE  tests only: write emails to this file instead of sending
 *
 * Without RESEND_API_KEY nothing is sent and in-app notifications still work.
 */
export const emailEnabled = () => Boolean(process.env.RESEND_API_KEY || process.env.EMAIL_OUTBOX_FILE);

const FROM = () => process.env.EMAIL_FROM || '3JN Fund <no-reply@3jncrowdfunding.com>';

export type Email = { to: string; subject: string; text: string; html?: string; replyTo?: string };

/** Where replies from a user with this role should go. */
export const replyToFor = (role?: string | null) =>
  process.env.EMAIL_REPLY_TO || contactEmail(role === 'INVESTOR' ? 'investors' : role === 'PROJECT_OWNER' ? 'founders' : 'support');

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/** A plain, branded HTML version of a short message with an optional button. */
export function emailHtml(opts: { heading: string; body: string; button?: { label: string; href: string }; footer?: string }) {
  const paras = opts.body.split(/\n{2,}/).map((p) => `<p style="margin:0 0 16px;line-height:1.55">${esc(p).replace(/\n/g, '<br>')}</p>`).join('');
  const button = opts.button
    ? `<p style="margin:24px 0"><a href="${esc(opts.button.href)}" style="background:#7cc4ff;color:#0a0f1e;text-decoration:none;font-weight:700;padding:12px 22px;border-radius:999px;display:inline-block">${esc(opts.button.label)}</a></p>`
    : '';
  return `<!doctype html><html><body style="margin:0;background:#f4f6fb;font-family:Inter,Segoe UI,Arial,sans-serif;color:#0e1530">
<div style="max-width:560px;margin:0 auto;padding:32px 20px">
<p style="font-size:22px;font-weight:800;margin:0 0 24px">3JN <span style="font-size:12px;letter-spacing:4px;color:#5b6b8c">FUND</span></p>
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
  const key = process.env.RESEND_API_KEY;
  if (!key) return false;
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
      body: JSON.stringify({
        from: FROM(),
        to: [msg.to],
        subject: msg.subject,
        text: msg.text,
        html: msg.html,
        reply_to: msg.replyTo ?? replyToFor(null),
      }),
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
