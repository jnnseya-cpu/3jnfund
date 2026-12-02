import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { SMTPServer } from 'smtp-server';
import type { AddressInfo } from 'node:net';
import { emailProvider, replyToFor, sendEmail, verifySmtp } from '@3jn/backend/email';

/** A real SMTP server on localhost, so the actual sending path is tested. */
const received: { from: string; to: string[]; data: string; user?: string }[] = [];
let server: SMTPServer;

beforeAll(async () => {
  server = new SMTPServer({
    authOptional: false,
    allowInsecureAuth: true,
    disabledCommands: ['STARTTLS'],
    onAuth(auth, _session, cb) {
      if (auth.username === 'no-reply@3jncrowdfunding.com' && auth.password === 'mail-pass') cb(null, { user: auth.username });
      else cb(new Error('Invalid login'));
    },
    onData(stream, session, cb) {
      let data = '';
      stream.on('data', (c) => (data += c));
      stream.on('end', () => {
        received.push({ from: session.envelope.mailFrom ? session.envelope.mailFrom.address : '', to: session.envelope.rcptTo.map((r) => r.address), data, user: session.user as string });
        cb();
      });
    },
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', () => r()));
  const port = (server.server.address() as AddressInfo).port;
  delete process.env.EMAIL_OUTBOX_FILE;
  Object.assign(process.env, { SMTP_HOST: '127.0.0.1', SMTP_PORT: String(port), SMTP_SECURE: 'false', SMTP_USER: 'no-reply@3jncrowdfunding.com', SMTP_PASSWORD: 'mail-pass' });
});

afterAll(() => new Promise<void>((r) => server.close(() => r())));

describe('email over your own SMTP server', () => {
  it('uses SMTP when SMTP_HOST is set, and the login works', async () => {
    expect(emailProvider()).toBe('smtp');
    expect(await verifySmtp()).toEqual({ ok: true });
  });

  it('delivers a message with sender, reply-to, text and HTML', async () => {
    const ok = await sendEmail({ to: 'investor@example.com', subject: 'Investment confirmed | 3JN Fund', text: 'Your investment is confirmed.', html: '<p>Your investment is confirmed.</p>', replyTo: replyToFor('INVESTOR') });
    expect(ok).toBe(true);
    const m = received.at(-1)!;
    expect(m.user).toBe('no-reply@3jncrowdfunding.com');
    expect(m.to).toEqual(['investor@example.com']);
    expect(m.from).toBe('no-reply@3jncrowdfunding.com');
    expect(m.data).toContain('Subject: Investment confirmed | 3JN Fund');
    expect(m.data).toContain('Reply-To: investors@3jncrowdfunding.com');
    expect(m.data).toContain('text/html');
  });

  it('reports a wrong password instead of failing silently', async () => {
    process.env.SMTP_PASSWORD = 'wrong';
    // A fresh connection is made per check, so the new password is used.
    const check = await verifySmtp();
    process.env.SMTP_PASSWORD = 'mail-pass';
    expect(check.ok).toBe(false);
  });
});
