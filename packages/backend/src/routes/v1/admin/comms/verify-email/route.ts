import { route, json, rateLimit } from '@3jn/backend/http';
import { requireRole } from '@3jn/backend/auth';
import { emailProvider, verifySmtp } from '@3jn/backend/email';

/** Logs in to the mail server (SMTP) without sending anything, and reports the result. */
export const POST = route(async () => {
  const admin = await requireRole('ADMIN', 'SUPER_ADMIN');
  await rateLimit(`smtp-verify:${admin.id}`, 20, 60 * 60_000);
  const provider = emailProvider();
  if (provider !== 'smtp') return json({ ok: false, provider, error: provider ? `Email goes through ${provider}, not SMTP.` : 'Email is not set up: add SMTP_HOST, SMTP_PORT, SMTP_USER and SMTP_PASSWORD.' });
  const r = await verifySmtp();
  return json({ ...r, provider, host: process.env.SMTP_HOST, port: Number(process.env.SMTP_PORT || 587), user: process.env.SMTP_USER });
});
