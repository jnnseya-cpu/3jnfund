import { describe, it, expect } from 'vitest';
import { EVENTS } from '../../packages/shared/src/comms';
import { Client, signup, staff, sql, uniqueEmail } from './helpers';

type Row = { event_key: string; channel: string; status: string; provider: string | null };
async function deliveries(userId: string, event: string, want = 1, ms = 5000): Promise<Row[]> {
  const end = Date.now() + ms;
  for (;;) {
    const rows = (await sql('select event_key, channel, status, provider from comm_deliveries where user_id = $1 and event_key = $2 order by created_at', [userId, event])) as Row[];
    if (rows.length >= want || Date.now() > end) return rows;
    await new Promise((r) => setTimeout(r, 100));
  }
}
const byChannel = (rows: Row[]) => Object.fromEntries(rows.map((r) => [r.channel, r.status]));

describe('communication engine', () => {
  it('fans an event out to its channels and logs every attempt', async () => {
    const { user } = await signup('INVESTOR');
    const rows = await deliveries(user.id, 'account.welcome', 2);
    expect(byChannel(rows)).toEqual({ inapp: 'delivered', email: 'sent' });
  });

  it('respects opt-outs, but mandatory notices still get through', async () => {
    const { c, user, email } = await signup('INVESTOR');
    const off = { email: false, sms: false };
    expect((await c.req('PUT', '/api/v1/user/notifications', { prefs: { 'Sign-in & security': off, 'Wallet & AI credits': off } })).status).toBe(200);

    // Optional notice: in-app only.
    const { c: admin } = await staff('ADMIN');
    await admin.post('/api/v1/admin/acu/grant', { userId: user.id, amount_acu: 50, reason: 'Test grant' });
    expect(byChannel(await deliveries(user.id, 'wallet.credits_added', 2))).toEqual({ inapp: 'delivered', email: 'opted_out' });

    // Mandatory notice: email and SMS are attempted anyway; WhatsApp stays off (opt-in); no phone means SMS is skipped.
    await c.post('/api/v1/auth/password', { currentPassword: 'Secret-pass-1', newPassword: 'Changed-pass-2' });
    const rows = byChannel(await deliveries(user.id, 'security.password_changed', 4));
    expect(rows).toEqual({ inapp: 'delivered', email: 'sent', sms: 'skipped', whatsapp: 'opted_out' });
    void email;
  });

  it('records SMS and WhatsApp as sandbox when no provider is set up', async () => {
    const { c, user } = await signup('INVESTOR');
    await c.patch('/api/v1/user/profile', { phone: '+44 7493 216101' });
    await c.req('PUT', '/api/v1/user/notifications', { prefs: { 'Sign-in & security': { whatsapp: true } } });
    await c.post('/api/v1/auth/password', { currentPassword: 'Secret-pass-1', newPassword: 'Changed-pass-2' });
    const rows = await deliveries(user.id, 'security.password_changed', 4);
    expect(byChannel(rows)).toMatchObject({ sms: 'sandbox', whatsapp: 'sandbox' });
  });

  it('warns about a sign-in from a new device, not a known one', async () => {
    const email = uniqueEmail('device');
    const c = new Client();
    const r = await c.post('/api/v1/auth/signup', { email, password: 'Secret-pass-1', name: 'Device Person', role: 'INVESTOR', country: 'Kenya' });
    const login = (ua: string) => new Client().post('/api/v1/auth/login', { email, password: 'Secret-pass-1' }, { 'user-agent': ua });
    const chrome = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36';
    await login(chrome); // first sign-in: no warning
    await login(chrome); // same device: no warning
    await new Promise((res) => setTimeout(res, 300));
    expect(await deliveries(r.data.user.id, 'security.new_sign_in', 1, 300)).toHaveLength(0);
    await login('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1');
    expect((await deliveries(r.data.user.id, 'security.new_sign_in', 2)).map((x) => x.channel).sort()).toEqual(['email', 'inapp']);
    const [n] = await sql(`select description from notifications where user_id = $1 and title = 'New sign-in to your account'`, [r.data.user.id]);
    expect(n.description).toContain('Safari on iOS');
  });

  it('gives admins the overview, an email preview and test sends', async () => {
    const { c: investor } = await signup('INVESTOR');
    expect((await investor.get('/api/v1/admin/comms')).status).toBe(403);

    const { c: admin, user } = await staff('ADMIN');
    const o = (await admin.get('/api/v1/admin/comms')).data;
    expect(o.totals.events).toBe(EVENTS.length);
    expect(o.totals.mandatory).toBe(EVENTS.filter((e) => e.mandatory).length);
    expect(o.channels.find((c: { channel: string }) => c.channel === 'inapp').wired).toBe(true);
    expect(o.channels.find((c: { channel: string }) => c.channel === 'push').wired).toBe(false);

    const preview = await admin.get('/api/v1/admin/comms/preview?event=investment.refunded');
    expect(preview.status).toBe(200);
    expect(String(preview.data)).toContain('Investment refunded');
    expect(preview.headers.get('content-type')).toContain('text/html');

    const t = await admin.post('/api/v1/admin/comms/test', { event: 'raise.succeeded' });
    expect(t.status).toBe(200);
    expect(t.data.deliveries.map((d: { channel: string }) => d.channel).sort()).toEqual(['email', 'inapp', 'push', 'sms', 'whatsapp']);
    expect((await admin.post('/api/v1/admin/comms/test', { event: 'not.an.event' })).status).toBe(400);
    const [n] = await sql(`select title from notifications where user_id = $1 order by created_at desc limit 1`, [user.id]);
    expect(n.title).toBe('[Test] Your raise succeeded');
  });

  it('rejects unknown topics or channels in preferences', async () => {
    const { c } = await signup('INVESTOR');
    expect((await c.req('PUT', '/api/v1/user/notifications', { prefs: { Nonsense: { email: false } } })).status).toBe(400);
    expect((await c.req('PUT', '/api/v1/user/notifications', { prefs: { Investing: { fax: false } } })).status).toBe(400);
    const g = (await c.get('/api/v1/user/notifications')).data;
    expect(g.categories.some((x: { name: string }) => x.name === 'Investing')).toBe(true);
  });
});
