import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { signup, staff, sql } from './helpers';

describe('platform settings', () => {
  it('shows what is set up and the fixed rules to staff only, never secret values', async () => {
    const { c: investor } = await signup();
    expect((await investor.get('/api/v1/admin/platform')).status).toBe(403);
    const { c: admin } = await staff('ADMIN');
    const r = await admin.get('/api/v1/admin/platform');
    expect(r.status).toBe(200);
    expect(r.data.controls.investmentsPaused).toBe(false);
    expect(r.data.integrations.find((i: { name: string }) => i.name === 'Email').on).toBe(true);
    expect(JSON.stringify(r.data.rules)).toMatch(/51%/);
    expect(JSON.stringify(r.data)).not.toMatch(/sk_|whsec_/);
    // Only the super admin can pause investments.
    expect((await admin.put('/api/v1/admin/platform', { investmentsPaused: true })).status).toBe(403);
  });

  it('pauses new investments with a message, and opens them again', async () => {
    const { c: boss } = await staff('SUPER_ADMIN');
    const { c: investor } = await signup();
    const paused = await boss.put('/api/v1/admin/platform', { investmentsPaused: true, pauseMessage: 'Back at 6pm.' });
    expect(paused.status).toBe(200);
    try {
      const r = await investor.post('/api/v1/investments', { projectId: '00000000-0000-0000-0000-000000000000', amount: 100, acceptRisk: true });
      expect(r.status).toBe(503);
      expect(r.data.code).toBe('INVESTMENTS_PAUSED');
      expect(r.data.error).toBe('Back at 6pm.');
    } finally {
      expect((await boss.put('/api/v1/admin/platform', { investmentsPaused: false })).status).toBe(200);
    }
    const r = await investor.post('/api/v1/investments', { projectId: '00000000-0000-0000-0000-000000000000', amount: 100, acceptRisk: true });
    expect(r.data.code).not.toBe('INVESTMENTS_PAUSED');
  });
});

describe('how long a raise stays open', () => {
  // Projects are taken live by an admin here, so the listing agent only recommends.
  beforeAll(async () => {
    const a = await staff('ADMIN');
    await a.c.req('PUT', '/api/v1/admin/ai', { agents: { 'listing-review': { autonomy: 'recommend' } } });
  });
  afterAll(async () => {
    const a = await staff('ADMIN');
    await a.c.req('PUT', '/api/v1/admin/ai', { agents: { 'listing-review': { autonomy: 'auto' } } });
  });
  const raise = (days?: number) => ({
    title: `Length ${Math.random().toString(36).slice(2, 7)}`, category: 'Energy', location: 'DR Congo', investmentStage: 'Seed', fundingType: 'Equity',
    minimumInvestmentAmount: 100, fundingRequestAmount: 5000, equityOffered: 10, founderDeclaration: true, riskDisclosureAccepted: true, termsAccepted: true, status: 'DRAFT',
    ...(days === undefined ? {} : { campaignDurationDays: days }),
  });

  it('accepts 1 to 3 months (30 to 90 days) and refuses anything shorter or longer', async () => {
    const { c } = await signup('PROJECT_OWNER');
    const short = await c.post('/api/v1/projects', raise(29));
    expect(short.status).toBe(400);
    expect(JSON.stringify(short.data)).toMatch(/at least 1 month/);
    const long = await c.post('/api/v1/projects', raise(91));
    expect(long.status).toBe(400);
    expect(JSON.stringify(long.data)).toMatch(/at most 3 months/);
    expect((await c.post('/api/v1/projects', raise(30))).data.campaignDurationDays).toBe(30);
    expect((await c.post('/api/v1/projects', raise(90))).data.campaignDurationDays).toBe(90);
    expect((await c.post('/api/v1/projects', raise())).data.campaignDurationDays).toBe(60);
  });

  it('brings an older raise saved with a longer duration within 3 months when it goes live', async () => {
    const { c, user } = await signup('PROJECT_OWNER');
    await sql(`update users set kyc_status = 'APPROVED' where id = $1`, [user.id]);
    const p = await c.post('/api/v1/projects', { ...raise(60), status: 'PENDING_REVIEW' });
    expect(p.status).toBe(201);
    await sql(`update projects set campaign_duration_days = 200 where id = $1`, [p.data.id]);
    const { c: admin } = await staff('ADMIN');
    expect((await admin.post(`/api/v1/admin/projects/${p.data.id}/decision`, { decision: 'LIVE' })).status).toBe(200);
    const [row] = await sql(`select campaign_duration_days as d, round(extract(epoch from (end_date - launched_at)) / 86400) as days from projects where id = $1`, [p.data.id]);
    expect(row.d).toBe(90);
    expect(Number(row.days)).toBe(90);
  });
});
