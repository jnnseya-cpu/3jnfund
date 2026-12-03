import { describe, it, expect } from 'vitest';
import { Client, uniqueEmail, signup, sql, PNG, BASE } from './helpers';

describe('accounts and sessions', () => {
  it('rejects weak passwords and invalid emails', async () => {
    const c = new Client();
    const weak = await c.post('/api/v1/auth/signup', { email: uniqueEmail(), password: 'short', name: 'A Person' });
    expect(weak.status).toBe(400);
    const noDigit = await c.post('/api/v1/auth/signup', { email: uniqueEmail(), password: 'onlyletters', name: 'A Person' });
    expect(noDigit.status).toBe(400);
    const badEmail = await c.post('/api/v1/auth/signup', { email: 'nope', password: 'Secret-pass-1', name: 'A Person' });
    expect(badEmail.status).toBe(400);
  });

  it('cannot self-assign a staff role at sign-up', async () => {
    const c = new Client();
    const r = await c.post('/api/v1/auth/signup', { email: uniqueEmail(), password: 'Secret-pass-1', name: 'Sneaky', role: 'SUPER_ADMIN' });
    expect(r.status).toBe(400);
  });

  it('signs up, stores a hashed password, grants the welcome bonus and starts a session', async () => {
    const { c, user, email } = await signup('INVESTOR');
    expect(user.email).toBe(email);
    expect(user.role).toBe('INVESTOR');
    expect(user.wallet.promoAcuBalance).toBe(100);
    expect(user).not.toHaveProperty('passwordHash');
    const me = await c.get('/api/v1/auth/me');
    expect(me.data.user.id).toBe(user.id);
    const [row] = await sql('select password_hash from users where id = $1', [user.id]);
    expect(row.password_hash).toMatch(/^scrypt\$/);
    expect(row.password_hash).not.toContain('Secret-pass-1');
  });

  it('treats emails case-insensitively and blocks duplicates', async () => {
    const { email } = await signup();
    const c = new Client();
    const dup = await c.post('/api/v1/auth/signup', { email: email.toUpperCase(), password: 'Secret-pass-1', name: 'Dup' });
    expect(dup.status).toBe(409);
  });

  it('logs in with correct credentials only, and logs out', async () => {
    const { email } = await signup();
    const c = new Client();
    const bad = await c.post('/api/v1/auth/login', { email, password: 'Wrong-pass-1' });
    expect(bad.status).toBe(401);
    expect(bad.data.error).toBe('Incorrect email or password.');
    const unknown = await c.post('/api/v1/auth/login', { email: uniqueEmail(), password: 'Wrong-pass-1' });
    expect(unknown.status).toBe(401);
    expect(unknown.data.error).toBe(bad.data.error); // No account enumeration.

    const ok = await c.post('/api/v1/auth/login', { email, password: 'Secret-pass-1' });
    expect(ok.status).toBe(200);
    expect((await c.get('/api/v1/auth/me')).data.user.email).toBe(email);

    await c.post('/api/v1/auth/logout');
    expect((await c.get('/api/v1/auth/me')).data.user).toBeNull();
  });

  it('session cookie is httpOnly and SameSite=Lax', async () => {
    const c = new Client();
    const r = await fetch('http://localhost:3100/api/v1/auth/signup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: uniqueEmail(), password: 'Secret-pass-1', name: 'Cookie Check' }),
    });
    const cookie = r.headers.getSetCookie().find((x) => x.startsWith('jn_session='))!;
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=Lax/i);
    void c;
  });

  it('changing password signs out other sessions', async () => {
    const { c, email } = await signup();
    const other = new Client();
    await other.post('/api/v1/auth/login', { email, password: 'Secret-pass-1' });
    const wrong = await c.post('/api/v1/auth/password', { currentPassword: 'nope', newPassword: 'New-secret-2' });
    expect(wrong.status).toBe(400);
    const ok = await c.post('/api/v1/auth/password', { currentPassword: 'Secret-pass-1', newPassword: 'New-secret-2' });
    expect(ok.status).toBe(200);
    expect((await other.get('/api/v1/auth/me')).data.user).toBeNull();
    expect((await c.get('/api/v1/auth/me')).data.user.email).toBe(email);
  });

  it('suspended users cannot sign in', async () => {
    const { email, user } = await signup();
    await sql(`update users set account_status = 'SUSPENDED' where id = $1`, [user.id]);
    const r = await new Client().post('/api/v1/auth/login', { email, password: 'Secret-pass-1' });
    expect(r.status).toBe(403);
  });

  it('updates the profile and marks it complete', async () => {
    const { c } = await signup();
    const r = await c.patch('/api/v1/user/profile', { name: 'New Name', phone: '+254700000000', country: 'Kenya' });
    expect(r.status).toBe(200);
    expect(r.data.user.name).toBe('New Name');
    expect(r.data.user.profileStatus).toBe('COMPLETE');
  });
});

describe('request security', () => {
  it('rejects cross-site POSTs', async () => {
    const r = await new Client().post('/api/v1/auth/login', { email: 'a@b.co', password: 'x' }, { Origin: 'https://evil.example' });
    expect(r.status).toBe(403);
  });

  it('requires sign-in for private endpoints', async () => {
    const c = new Client();
    for (const p of ['/api/v1/user/profile', '/api/v1/user/investments', '/api/v1/wallet', '/api/v1/kyc/status', '/api/v1/notifications']) {
      expect((await c.get(p)).status, p).toBe(401);
    }
  });

  it('blocks non-staff from admin endpoints', async () => {
    const { c } = await signup();
    for (const p of ['/api/v1/admin/users', '/api/v1/admin/telemetry', '/api/v1/admin/kyc/pending', '/api/v1/admin/audit/logs']) {
      expect((await c.get(p)).status, p).toBe(403);
    }
  });
});

describe('rate limiting', () => {
  it('locks an email after repeated wrong passwords', async () => {
    const { email } = await signup();
    let last = 0;
    for (let i = 0; i < 9; i++) {
      // A fresh client (new IP) each time: the per-email limit must still apply.
      last = (await new Client().post('/api/v1/auth/login', { email, password: 'Wrong-pass-1' })).status;
    }
    expect(last).toBe(429);
  });
});

describe('profile picture and cover', () => {
  it('are saved on the account and come back on every page load', async () => {
    const { c } = await signup('INVESTOR');
    const up = async (purpose: 'avatar' | 'cover') => {
      const form = new FormData();
      form.append('purpose', purpose);
      form.append('file', new Blob([PNG], { type: 'image/png' }), `${purpose}.png`);
      const r = await c.req('POST', '/api/v1/files', form);
      expect(r.status).toBe(201);
      return r.data.url as string;
    };
    const avatarUrl = await up('avatar');
    const coverImageUrl = await up('cover');
    expect((await c.req('PATCH', '/api/v1/user/profile', { avatarUrl })).status).toBe(200);
    expect((await c.req('PATCH', '/api/v1/user/profile', { coverImageUrl })).status).toBe(200);

    const me = (await c.get('/api/v1/auth/me')).data.user;
    expect(me.avatarUrl).toBe(avatarUrl);
    expect(me.coverImageUrl).toBe(coverImageUrl);

    // Saving other profile fields keeps the pictures.
    await c.req('PATCH', '/api/v1/user/profile', { name: 'Picture Keeper', bio: 'Saving my bio must not remove my photos.' });
    const again = (await c.get('/api/v1/auth/me')).data.user;
    expect([again.avatarUrl, again.coverImageUrl]).toEqual([avatarUrl, coverImageUrl]);

    // The pictures are public files: anyone (and the browser without a session) can load them.
    const anon = await fetch(`${BASE}${avatarUrl}`);
    expect(anon.status).toBe(200);
    expect(anon.headers.get('content-type')).toContain('image/png');
  });

  it('stops password guessing on one account, even from many addresses, and keeps the count in the database', async () => {
    const email = uniqueEmail('guess');
    await new Client().post('/api/v1/auth/signup', { email, password: 'Secret-pass-1', name: 'A Person' });
    const statuses: number[] = [];
    for (let i = 0; i < 9; i++) statuses.push((await new Client().post('/api/v1/auth/login', { email, password: `Wrong-pass-${i}` })).status);
    expect(statuses.slice(0, 8).every((s) => s === 401)).toBe(true);
    expect(statuses[8]).toBe(429);
    // Even the right password waits until the window passes.
    expect((await new Client().post('/api/v1/auth/login', { email, password: 'Secret-pass-1' })).status).toBe(429);
    const [row] = await sql(`select count(*)::int as n from rate_limits where count > 8`);
    expect(row.n).toBeGreaterThan(0);
  });
});

