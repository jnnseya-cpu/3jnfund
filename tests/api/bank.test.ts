import { describe, it, expect } from 'vitest';
import { BASE, Client, signup, staff, sql } from './helpers';
import { signWebhook } from './fake-plaid';

const link = (c: Client, publicToken: string) =>
  c.post('/api/v1/bank/exchange', { publicToken, accountId: 'acc-checking', institution: { id: 'ins_109508', name: 'First Platypus Bank' }, consent: true });

async function webhook(body: object, signature?: string) {
  const raw = JSON.stringify(body);
  const res = await fetch(`${BASE}/api/v1/bank/webhook`, { method: 'POST', headers: { 'content-type': 'application/json', 'plaid-verification': signature ?? signWebhook(raw) }, body: raw });
  return res.status;
}

describe('bank linking with Plaid (on when Plaid keys are set)', () => {
  it('is offered only where Plaid works', async () => {
    const { c: kenya } = await signup('INVESTOR', { country: 'Kenya' });
    const k = await kenya.get('/api/v1/bank');
    expect(k.data).toMatchObject({ enabled: true, available: false, links: [] });
    expect((await kenya.post('/api/v1/bank/link-token', {})).status).toBe(400);

    const { c: us } = await signup('INVESTOR', { country: 'United States' });
    expect((await us.get('/api/v1/bank')).data.available).toBe(true);
    const t = await us.post('/api/v1/bank/link-token', {});
    expect(t.status).toBe(200);
    expect(t.data.linkToken).toMatch(/^link-sandbox-/);
  });

  it('links an account, confirms the holder, and never exposes the access token', async () => {
    const { c, user } = await signup('INVESTOR', { country: 'United States' });
    expect((await c.post('/api/v1/bank/exchange', { publicToken: 'public-sandbox-match', accountId: 'acc-checking' })).status).toBe(400); // no consent
    const r = await link(c, 'public-sandbox-match');
    expect(r.status).toBe(201);
    expect(r.data.link).toMatchObject({ institutionName: 'First Platypus Bank', accountMask: '0000', ownership: 'VERIFIED', status: 'ACTIVE' });
    expect(JSON.stringify(r.data)).not.toContain('access-');
    const [row] = await sql('select access_token_enc from bank_links where user_id = $1', [user.id]);
    expect(row.access_token_enc).toMatch(/^v1:/);
    expect(row.access_token_enc).not.toContain('access-');
  });

  it('flags a holder name that does not match, or that the bank did not share', async () => {
    const { c } = await signup('INVESTOR', { country: 'United Kingdom' });
    expect((await link(c, 'public-sandbox-mismatch')).data.link.ownership).toBe('MISMATCH');
    const { c: c2 } = await signup('INVESTOR', { country: 'United Kingdom' });
    expect((await link(c2, 'public-sandbox-noidentity')).data.link.ownership).toBe('UNAVAILABLE');
  });

  it('shows compliance staff the bank check with the identity application', async () => {
    const { c, user } = await signup('INVESTOR', { country: 'United States' });
    await link(c, 'public-sandbox-match');
    await sql(`insert into kyc_applications (user_id, status, first_name, last_name, country) values ($1, 'SUBMITTED', 'Test', 'Person', 'United States')`, [user.id]);
    const { c: officer } = await staff('COMPLIANCE_OFFICER');
    const apps = (await officer.get('/api/v1/admin/kyc/pending')).data.applications;
    const mine = apps.find((a: { userId: string }) => a.userId === user.id);
    expect(mine.bankLinks[0]).toMatchObject({ ownership: 'VERIFIED', accountMask: '0000' });
  });

  it('follows signed notices from Plaid: reconnect needed, repaired, revoked', async () => {
    const { c, user } = await signup('INVESTOR', { country: 'United States' });
    await link(c, 'public-sandbox-match');
    const [{ item_id }] = await sql('select item_id from bank_links where user_id = $1', [user.id]);

    // Unsigned, badly signed or tampered notices are refused.
    expect(await webhook({ webhook_type: 'ITEM', webhook_code: 'ERROR', item_id }, 'not-a-jwt')).toBe(401);
    expect(await webhook({ webhook_type: 'ITEM', webhook_code: 'ERROR', item_id }, signWebhook('{"other":"body"}'))).toBe(401);
    expect(await webhook({ webhook_type: 'ITEM', webhook_code: 'ERROR', item_id }, signWebhook(JSON.stringify({ webhook_type: 'ITEM', webhook_code: 'ERROR', item_id }), Math.floor(Date.now() / 1000) - 3600))).toBe(401);

    expect(await webhook({ webhook_type: 'ITEM', webhook_code: 'ERROR', item_id, error: { error_code: 'ITEM_LOGIN_REQUIRED' } })).toBe(200);
    expect((await c.get('/api/v1/bank')).data.links[0].status).toBe('LOGIN_REQUIRED');
    const [note] = await sql(`select title from notifications where user_id = $1 and title = 'Reconnect your bank'`, [user.id]);
    expect(note).toBeTruthy();
    // Reconnecting opens Plaid Link in update mode for that link.
    const linkId = (await c.get('/api/v1/bank')).data.links[0].id;
    expect((await c.post('/api/v1/bank/link-token', { reconnectId: linkId })).data.linkToken).toMatch(/-update$/);

    expect(await webhook({ webhook_type: 'ITEM', webhook_code: 'LOGIN_REPAIRED', item_id })).toBe(200);
    expect((await c.get('/api/v1/bank')).data.links[0].status).toBe('ACTIVE');

    expect(await webhook({ webhook_type: 'ITEM', webhook_code: 'USER_PERMISSION_REVOKED', item_id })).toBe(200);
    expect((await c.get('/api/v1/bank')).data.links).toHaveLength(0);
  });

  it('removes a link: access is revoked at Plaid and the token is deleted', async () => {
    const { c, user } = await signup('INVESTOR', { country: 'United States' });
    const id = (await link(c, 'public-sandbox-match')).data.link.id;
    const { c: other } = await signup('INVESTOR', { country: 'United States' });
    expect((await other.req('DELETE', `/api/v1/bank/${id}`)).status).toBe(404);
    expect((await c.req('DELETE', `/api/v1/bank/${id}`)).status).toBe(200);
    expect((await c.get('/api/v1/bank')).data.links).toHaveLength(0);
    const [row] = await sql('select status, access_token_enc from bank_links where user_id = $1', [user.id]);
    expect(row).toMatchObject({ status: 'REVOKED', access_token_enc: 'removed' });
  });
});
