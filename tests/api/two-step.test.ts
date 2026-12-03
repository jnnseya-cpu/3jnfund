import { describe, it, expect } from 'vitest';
import { createHmac } from 'node:crypto';
import { Client, signup, staff } from './helpers';

/** An independent RFC 6238 code generator, so the test does not trust the server's own. */
function code(secret: string, step: number) {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let bits = '';
  for (const ch of secret) bits += alphabet.indexOf(ch).toString(2).padStart(5, '0');
  const key = Buffer.from(bits.match(/.{8}/g)!.map((b) => parseInt(b, 2)));
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const h = createHmac('sha1', key).update(counter).digest();
  const o = h[h.length - 1] & 15;
  return String((h.readUInt32BE(o) & 0x7fffffff) % 1_000_000).padStart(6, '0');
}
const step = () => Math.floor(Date.now() / 30_000);

describe('two-step sign-in', () => {
  it('sets up with the password and a code, then asks for a code at every sign-in', async () => {
    const { c, email } = await signup('INVESTOR');
    expect((await c.get('/api/v1/auth/2fa')).data).toMatchObject({ enabled: false, required: false });

    expect((await c.post('/api/v1/auth/2fa/setup', { password: 'wrong' })).status).toBe(400);
    const setup = await c.post('/api/v1/auth/2fa/setup', { password: 'Secret-pass-1' });
    expect(setup.status).toBe(200);
    const secret: string = setup.data.secret;
    expect(setup.data.otpauthUrl).toContain(`secret=${secret}`);

    expect((await c.post('/api/v1/auth/2fa/enable', { code: '000000' === code(secret, step()) ? '111111' : '000000' })).status).toBe(400);
    const s0 = step();
    const on = await c.post('/api/v1/auth/2fa/enable', { code: code(secret, s0) });
    expect(on.status).toBe(200);
    expect(on.data.recoveryCodes).toHaveLength(10);
    expect((await c.get('/api/v1/auth/me')).data.user.twoFactorEnabled).toBe(true);

    // The password alone no longer opens a session.
    const d = new Client();
    const first = await d.post('/api/v1/auth/login', { email, password: 'Secret-pass-1' });
    expect(first.status).toBe(200);
    expect(first.data).toMatchObject({ twoFactorRequired: true });
    expect(first.data.user).toBeUndefined();
    expect(d.cookie).toBe('');
    expect((await d.get('/api/v1/auth/me')).data.user).toBeNull();

    // A code already used (at set-up) cannot be used again; a forged challenge is refused.
    expect((await d.post('/api/v1/auth/2fa/verify', { challenge: first.data.challenge, code: code(secret, s0) })).status).toBe(401);
    expect((await d.post('/api/v1/auth/2fa/verify', { challenge: first.data.challenge.replace(/.$/, 'x'), code: code(secret, s0 + 1) })).status).toBe(400);
    const ok = await d.post('/api/v1/auth/2fa/verify', { challenge: first.data.challenge, code: code(secret, s0 + 1) });
    expect(ok.status).toBe(200);
    expect(ok.data.user.email).toBe(email);
    expect((await d.get('/api/v1/auth/me')).data.user.email).toBe(email);

    // A recovery code works once.
    const e = new Client();
    const again = await e.post('/api/v1/auth/login', { email, password: 'Secret-pass-1' });
    const rc = on.data.recoveryCodes[0];
    const viaRecovery = await e.post('/api/v1/auth/2fa/verify', { challenge: again.data.challenge, code: rc });
    expect(viaRecovery.status).toBe(200);
    expect(viaRecovery.data.recoveryCodesLeft).toBe(9);
    const f = new Client();
    const third = await f.post('/api/v1/auth/login', { email, password: 'Secret-pass-1' });
    expect((await f.post('/api/v1/auth/2fa/verify', { challenge: third.data.challenge, code: rc })).status).toBe(401);

    // Turning it off needs the password and a code.
    expect((await c.post('/api/v1/auth/2fa/disable', { password: 'wrong', code: on.data.recoveryCodes[1] })).status).toBe(400);
    expect((await c.post('/api/v1/auth/2fa/disable', { password: 'Secret-pass-1', code: on.data.recoveryCodes[1] })).status).toBe(200);
    const plain = await new Client().post('/api/v1/auth/login', { email, password: 'Secret-pass-1' });
    expect(plain.data.user.email).toBe(email);
  });

  it('keeps staff out of staff tools until two-step sign-in is on', async () => {
    const { c } = await staff('ADMIN', { twoStep: false });
    const me = (await c.get('/api/v1/auth/me')).data.user;
    expect(me).toMatchObject({ twoFactorEnabled: false, twoFactorRequired: true });
    const blocked = await c.get('/api/v1/admin/platform');
    expect(blocked.status).toBe(403);
    expect(blocked.data.code).toBe('TWO_FACTOR_REQUIRED');

    const setup = await c.post('/api/v1/auth/2fa/setup', { password: 'Secret-pass-1' });
    expect((await c.post('/api/v1/auth/2fa/enable', { code: code(setup.data.secret, step()) })).status).toBe(200);
    expect((await c.get('/api/v1/admin/platform')).status).toBe(200);
  });
});
