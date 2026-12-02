import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { Client, signup, staff, approveKyc, sql, clearPayoutBlockers } from './helpers';

const cron = () => new Client().get('/api/v1/agents/cron', { Authorization: 'Bearer test-cron-secret' });

async function liveProject(owner: Awaited<ReturnType<typeof signup>>, admin: Awaited<ReturnType<typeof staff>>, extra: Record<string, unknown>) {
  const p = await owner.c.post('/api/v1/projects', {
    title: `Lifecycle ${Math.random().toString(36).slice(2, 7)}`, category: 'Agriculture & AgriTech', location: 'Kenya', investmentStage: 'Seed', fundingType: 'Equity',
    minimumInvestmentAmount: 100, equityOffered: 10, founderDeclaration: true, riskDisclosureAccepted: true, termsAccepted: true, status: 'PENDING_REVIEW', ...extra,
  });
  expect(p.status).toBe(201);
  // Take it live directly (the agents' own behaviour is covered elsewhere).
  const d = await admin.c.post(`/api/v1/admin/projects/${p.data.id}/decision`, { decision: 'LIVE' });
  expect(d.status).toBe(200);
  return p.data;
}

async function investor(amountsInto?: { projectId: string; amount: number }) {
  const i = await signup('INVESTOR');
  await approveKyc(i.user.id);
  if (amountsInto) expect((await i.c.post('/api/v1/investments', { ...amountsInto, acceptRisk: true })).status).toBe(201);
  return i;
}

// Projects are taken live by the admin below, so the listing agent only recommends here.
beforeAll(async () => {
  const a = await staff('ADMIN');
  await a.c.req('PUT', '/api/v1/admin/ai', { agents: { 'listing-review': { autonomy: 'recommend' } } });
});
afterAll(async () => {
  const a = await staff('ADMIN');
  await a.c.req('PUT', '/api/v1/admin/ai', { agents: { 'listing-review': { autonomy: 'auto' } } });
});

describe('automated funding lifecycle', () => {
  it('pays the founder once the raise is funded, the documents are accepted and the issuer agreement is signed', async () => {
    const admin = await staff('ADMIN');
    const owner = await signup('PROJECT_OWNER');
    await approveKyc(owner.user.id);
    const p = await liveProject(owner, admin, { fundingRequestAmount: 2000 }); // target 2,100
    // 2.5% individual limit on a 10% offer: at most 525 each, so four investors fill it.
    for (let i = 0; i < 4; i++) await investor({ projectId: p.id, amount: 525 });
    expect((await new Client().get(`/api/v1/projects/${p.slug}`)).data.status).toBe('FUNDED');

    const r = await cron();
    expect(r.status).toBe(200);
    expect(r.data.lifecycle.closedSuccess).toBeGreaterThanOrEqual(1);
    // Held until the founder signs the issuer agreement and the company documents are accepted.
    const [held] = await sql('select status from payouts where project_id = $1', [p.id]);
    expect(held.status).toBe('WAITING_FOR_SIGNATURE');
    await clearPayoutBlockers(owner.c, admin.c);
    await cron();
    const [payout] = await sql('select gross_amount, success_fee, net_amount, status, transfer_reference from payouts where project_id = $1', [p.id]);
    expect(payout).toMatchObject({ gross_amount: '2100', success_fee: '100', net_amount: '2000', status: 'PAID' });
    expect(payout.transfer_reference).toMatch(/^SIMULATED-/);
    const [proj] = await sql('select status, outcome from projects where id = $1', [p.id]);
    expect(proj).toEqual({ status: 'FUNDED', outcome: 'SUCCESS' });
    const notes = await owner.c.get('/api/v1/notifications');
    expect(notes.data.map((n: any) => n.title)).toEqual(expect.arrayContaining(['Your raise succeeded', 'Funds sent']));

    // Running again does not pay twice.
    await cron();
    const [{ n }] = await sql('select count(*)::int as n from payouts where project_id = $1', [p.id]);
    expect(n).toBe(1);
  });

  it('refunds every investor in full when a raise misses its minimum', async () => {
    const admin = await staff('ADMIN');
    const owner = await signup('PROJECT_OWNER');
    await approveKyc(owner.user.id);
    const p = await liveProject(owner, admin, { fundingRequestAmount: 20000, minimumFundingThreshold: 10000 });
    const a = await investor({ projectId: p.id, amount: 1000 });
    await investor({ projectId: p.id, amount: 500 });

    // Not due yet: nothing happens.
    await cron();
    expect((await sql('select outcome from projects where id = $1', [p.id]))[0].outcome).toBeNull();

    await sql(`update projects set end_date = now() - interval '1 hour' where id = $1`, [p.id]);
    const r = await cron();
    expect(r.data.lifecycle.closedFailed).toBeGreaterThanOrEqual(1);
    const [proj] = await sql('select status, outcome from projects where id = $1', [p.id]);
    expect(proj).toEqual({ status: 'CLOSED', outcome: 'FAILED' });
    const invs = await sql('select status from investments where project_id = $1', [p.id]);
    expect(invs.every((i: any) => i.status === 'REFUNDED')).toBe(true);
    expect((await sql('select count(*)::int as n from payouts where project_id = $1', [p.id]))[0].n).toBe(0);
    const notes = await a.c.get('/api/v1/notifications');
    expect(notes.data.some((n: any) => n.title === 'Investment refunded' && n.description.includes('1,020'))).toBe(true);
  });

  it('cancels checkouts left unpaid for a day', async () => {
    const admin = await staff('ADMIN');
    const owner = await signup('PROJECT_OWNER');
    await approveKyc(owner.user.id);
    const p = await liveProject(owner, admin, { fundingRequestAmount: 50000 });
    const i = await investor();
    const [row] = await sql(`insert into investments (investor_id, project_id, amount, status, created_at) values ($1, $2, 500, 'PAYMENT_PENDING', now() - interval '2 days') returning id`, [i.user.id, p.id]);
    await cron();
    expect((await sql('select status from investments where id = $1', [row.id]))[0].status).toBe('CANCELLED');
  });
});
