import { describe, it, expect } from 'vitest';
import { Client, signup, staff } from './helpers';

describe('error watch', () => {
  it('records browser errors without personal data, groups repeats, and lets admins resolve them', async () => {
    const c = new Client();
    const report = { name: 'TypeError', message: `x is undefined for visitor ${Date.now()} jane@example.com`, stack: 'TypeError: x\n    at Page (app/page.js:1:1)', page: '/projects/solar-farm?ref=mail' };
    for (let i = 0; i < 3; i++) expect((await c.post('/api/v1/errors', report)).status).toBe(202);

    const { c: user } = await signup('INVESTOR');
    expect((await user.get('/api/v1/admin/errors')).status).toBe(403);

    const { c: admin } = await staff('ADMIN');
    const list = await admin.get('/api/v1/admin/errors');
    expect(list.status).toBe(200);
    const mine = list.data.errors.find((e: any) => e.route === '/projects/solar-farm' && e.message.includes('[email]'));
    expect(mine).toMatchObject({ source: 'client', count: 3, status: 'open' });
    expect(JSON.stringify(mine)).not.toContain('jane@example.com');
    expect(list.data.setup).toMatchObject({ recording: true });

    expect((await admin.req('PATCH', `/api/v1/admin/errors/${mine.id}`, { status: 'resolved' })).status).toBe(200);
    // It comes back: open again.
    await c.post('/api/v1/errors', report);
    const again = (await admin.get('/api/v1/admin/errors')).data.errors.find((e: any) => e.id === mine.id);
    expect(again).toMatchObject({ status: 'open', count: 4 });
  });

  it('limits how many errors one address can send', async () => {
    const c = new Client();
    const statuses: number[] = [];
    for (let i = 0; i < 22; i++) statuses.push((await c.post('/api/v1/errors', { message: `flood ${i}`, page: '/' })).status);
    expect(statuses.filter((s) => s === 429).length).toBe(2);
  });
});
