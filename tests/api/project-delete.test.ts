import { describe, it, expect } from 'vitest';
import { Client, signup, staff, approveKyc, sql } from './helpers';

async function liveProject(owner: Awaited<ReturnType<typeof signup>>, admin: Awaited<ReturnType<typeof staff>>, extra: Record<string, unknown> = {}) {
  const p = await owner.c.post('/api/v1/projects', {
    title: `Delete ${Math.random().toString(36).slice(2, 7)}`, category: 'Agriculture & AgriTech', location: 'Kenya', investmentStage: 'Seed', fundingType: 'Equity',
    minimumInvestmentAmount: 100, equityOffered: 10, founderDeclaration: true, riskDisclosureAccepted: true, termsAccepted: true, status: 'PENDING_REVIEW', fundingRequestAmount: 20000, ...extra,
  });
  expect(p.status).toBe(201);
  expect((await admin.c.post(`/api/v1/admin/projects/${p.data.id}/decision`, { decision: 'LIVE' })).status).toBe(200);
  return p.data;
}

describe('founders deleting their raise', () => {
  it('deletes a draft for good, and only for its owner', async () => {
    const owner = await signup('PROJECT_OWNER');
    const p = await owner.c.post('/api/v1/projects', { title: `Draft ${Math.random().toString(36).slice(2, 7)}`, status: 'DRAFT' });
    expect(p.status).toBe(201);
    const stranger = await signup('PROJECT_OWNER');
    expect((await stranger.c.req('DELETE', `/api/v1/projects/${p.data.id}`)).status).toBe(404);
    expect((await new Client().req('DELETE', `/api/v1/projects/${p.data.id}`)).status).toBe(401);
    const r = await owner.c.req('DELETE', `/api/v1/projects/${p.data.id}`);
    expect(r.status).toBe(200);
    expect(r.data).toMatchObject({ result: 'deleted', refunded: 0 });
    expect((await sql('select count(*)::int as n from projects where id = $1', [p.data.id]))[0].n).toBe(0);
  });

  it('withdraws a live raise with paid investors and refunds them', async () => {
    const admin = await staff('ADMIN');
    const owner = await signup('PROJECT_OWNER');
    await approveKyc(owner.user.id);
    const p = await liveProject(owner, admin);
    const i = await signup('INVESTOR');
    await approveKyc(i.user.id);
    expect((await i.c.post('/api/v1/investments', { projectId: p.id, amount: 500, acceptRisk: true })).status).toBe(201);

    const r = await owner.c.req('DELETE', `/api/v1/projects/${p.id}`);
    expect(r.status).toBe(200);
    expect(r.data).toMatchObject({ result: 'withdrawn', refunded: 1, refundsPending: 0 });
    const [proj] = await sql('select status, outcome, withdrawn_at from projects where id = $1', [p.id]);
    expect(proj).toMatchObject({ status: 'CLOSED', outcome: 'FAILED' });
    expect(proj.withdrawn_at).not.toBeNull();
    const invs = await sql('select status from investments where project_id = $1', [p.id]);
    expect(invs.every((x: any) => x.status === 'REFUNDED')).toBe(true);

    // Gone for the public and the founder's dashboard; still visible to the investor.
    expect((await new Client().get(`/api/v1/projects/${p.slug}`)).status).toBe(404);
    expect((await i.c.get(`/api/v1/projects/${p.slug}`)).status).toBe(200);
    const dash = await owner.c.get('/api/v1/dashboard/founder');
    expect(JSON.stringify(dash.data)).not.toContain(p.id);
    // A second delete finds nothing.
    expect((await owner.c.req('DELETE', `/api/v1/projects/${p.id}`)).status).toBe(404);
  });

  it('refuses a raise that reached its goal', async () => {
    const admin = await staff('ADMIN');
    const owner = await signup('PROJECT_OWNER');
    await approveKyc(owner.user.id);
    const p = await liveProject(owner, admin);
    await sql(`update projects set status = 'FUNDED' where id = $1`, [p.id]);
    const r = await owner.c.req('DELETE', `/api/v1/projects/${p.id}`);
    expect(r.status).toBe(409);
    expect(r.data.code ?? r.data.error?.code).toBe('FUNDED_CANNOT_DELETE');
  });
});
