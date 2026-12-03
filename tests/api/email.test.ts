import { spawnSync } from 'node:child_process';
import { describe, it, expect } from 'vitest';
import { Client, signup, sentEmails, uniqueEmail, TEST_DB } from './helpers';

const waitFor = async <T>(fn: () => T | undefined, ms = 5000): Promise<T> => {
  const end = Date.now() + ms;
  for (;;) {
    const v = fn();
    if (v) return v;
    if (Date.now() > end) throw new Error('timed out');
    await new Promise((r) => setTimeout(r, 100));
  }
};

describe('email, password reset and the admin from settings', () => {
  it('resets a forgotten password with a one-time emailed link', async () => {
    const { c: old, email } = await signup('INVESTOR');
    const r = await new Client().post('/api/v1/auth/forgot-password', { email });
    expect(r.status).toBe(200);
    expect(r.data.emailEnabled).toBe(true);

    const mail = await waitFor(() => sentEmails(email).find((m) => m.subject.includes('Reset')));
    expect(mail.replyTo).toBe('investors@3jncrowdfunding.com');
    const token = /token=([\w-]+)/.exec(mail.text)?.[1];
    expect(token).toBeTruthy();

    const fresh = new Client();
    const reset = await fresh.post('/api/v1/auth/reset-password', { token, password: 'Brand-new-pass-9' });
    expect(reset.status).toBe(200);
    expect((await fresh.get('/api/v1/auth/me')).data.user.email).toBe(email);
    // Every other device is signed out, and the link works only once.
    expect((await old.get('/api/v1/auth/me')).data.user).toBeNull();
    expect((await new Client().post('/api/v1/auth/reset-password', { token, password: 'Another-pass-9' })).status).toBe(400);
    // The new password works.
    expect((await new Client().post('/api/v1/auth/login', { email, password: 'Brand-new-pass-9' })).status).toBe(200);
  });

  it('answers the same for unknown emails, without sending anything', async () => {
    const email = uniqueEmail('nobody');
    const r = await new Client().post('/api/v1/auth/forgot-password', { email });
    expect(r.status).toBe(200);
    await new Promise((res) => setTimeout(res, 300));
    expect(sentEmails(email)).toHaveLength(0);
  });

  it('emails notifications, with replies going to the right team', async () => {
    // Signing up sends the "Welcome" notification.
    const { email } = await signup('PROJECT_OWNER');
    const mail = await waitFor(() => sentEmails(email).find((m) => m.subject.startsWith('Welcome')));
    expect(mail.subject).toBe('Welcome to 3JN Fund | 3JN Fund');
    expect(mail.replyTo).toBe('founders@3jncrowdfunding.com');
    expect(mail.text).toMatch(/Open 3JN Fund: https?:\/\/\S+\/kyc/);
  });

  it('creates the super admin from ADMIN_EMAIL and ADMIN_PASSWORD on deploy, and they can sign in', async () => {
    const email = uniqueEmail('owner');
    const run = spawnSync('npx', ['tsx', 'scripts/db-migrate.ts'], {
      cwd: 'packages/backend',
      env: { ...process.env, DATABASE_URL: TEST_DB, ADMIN_EMAIL: email, ADMIN_PASSWORD: 'Owner-pass-2026', ADMIN_NAME: 'Site Owner' },
      encoding: 'utf8',
    });
    expect(run.stdout + run.stderr).toContain('Admin account created');
    const c = new Client();
    const login = await c.post('/api/v1/auth/login', { email, password: 'Owner-pass-2026' });
    expect(login.status).toBe(200);
    expect(login.data.user.role).toBe('SUPER_ADMIN');
    // Staff tools wait until two-step sign-in is on.
    const blocked = await c.get('/api/v1/admin/users');
    expect(blocked.status).toBe(403);
    expect(blocked.data.code).toBe('TWO_FACTOR_REQUIRED');
    expect((await c.get('/api/v1/auth/2fa')).data.required).toBe(true);
  });

  it('asks new accounts to confirm their email before submitting a raise or investing', async () => {
    const { c, email, user } = await signup('PROJECT_OWNER', { unconfirmed: true });
    expect(user.emailVerified).toBe(false);
    const mail = sentEmails(email).find((m) => m.subject === 'Confirm your email for 3JN Fund');
    expect(mail).toBeTruthy();
    const token = /verify-email\?token=([A-Za-z0-9_.-]+)/.exec(mail!.text)![1];

    const raise = { title: 'Unconfirmed Solar', category: 'Renewable Energy', location: 'Kenya', investmentStage: 'Seed', fundingType: 'Equity', fundingRequestAmount: 20000, minimumInvestmentAmount: 100, equityOffered: 15, founderDeclaration: true, riskDisclosureAccepted: true, termsAccepted: true, imageUrl: '/images/projects/solar.jpg', status: 'PENDING_REVIEW' };
    const blocked = await c.post('/api/v1/projects', raise);
    expect(blocked.status).toBe(403);
    expect(blocked.data.code).toBe('EMAIL_NOT_VERIFIED');

    // A forged or altered link is refused; the real one confirms the address, and can be opened again.
    expect((await new Client().post('/api/v1/auth/verify-email', { token: token.slice(0, -2) + 'xx' })).status).toBe(400);
    expect((await new Client().post('/api/v1/auth/verify-email', { token })).status).toBe(200);
    expect((await new Client().post('/api/v1/auth/verify-email', { token })).status).toBe(200);
    expect((await c.get('/api/v1/auth/me')).data.user.emailVerified).toBe(true);
    expect((await c.post('/api/v1/projects', raise)).status).toBe(201);
  });

  it('sends the confirmation link again on request', async () => {
    const { c, email } = await signup('INVESTOR', { unconfirmed: true });
    const before = sentEmails(email).length;
    const r = await c.post('/api/v1/auth/verify-email/resend', {});
    expect(r.status).toBe(200);
    expect(sentEmails(email).length).toBe(before + 1);
  });

  it('has no "I am human" check until its keys are set', async () => {
    expect((await new Client().get('/api/v1/auth/human-check')).data).toEqual({ provider: null, siteKey: null });
  });
});
