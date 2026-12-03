import { describe, it, expect } from 'vitest';
import { Client, signup, sql, BASE } from './helpers';

const KEY = 'test-nichefinder-key';

async function fundedRaise() {
  const owner = await signup('PROJECT_OWNER');
  const p = await owner.c.post('/api/v1/projects', {
    title: `Harbour Cold Store ${Date.now()}`, category: 'Agriculture', location: 'Ghana', investmentStage: 'Growth', fundingType: 'Equity',
    shortSummary: 'Cold storage for fishers at Tema harbour.', fundingRequestAmount: 40000, minimumInvestmentAmount: 50, equityOffered: 10,
    useOfFunds: 'Cold rooms 60%, solar 30%, working capital 10%.', revenueForecast: 'Year 1: $60,000; Year 2: $110,000.', status: 'DRAFT',
  });
  return { owner, id: p.data.id as string };
}

describe('Niche Finder hand-off after a successful raise', () => {
  it('lets only the founder of a successful raise carry it over, and Niche Finder read it with its key', async () => {
    const { owner, id } = await fundedRaise();
    // Not funded yet: no hand-off.
    expect((await owner.c.post('/api/v1/partners/nichefinder/handoff', { projectId: id })).status).toBe(409);
    await sql(`update projects set status = 'FUNDED', outcome = 'SUCCESS', raised_amount = 42000, investor_count = 37 where id = $1`, [id]);

    // Someone else's raise: not found.
    const other = await signup('PROJECT_OWNER');
    expect((await other.c.post('/api/v1/partners/nichefinder/handoff', { projectId: id })).status).toBe(404);

    const h = await owner.c.post('/api/v1/partners/nichefinder/handoff', { projectId: id });
    expect(h.status).toBe(200);
    const url = new URL(h.data.url);
    expect(url.hostname).toBe('nichefinderhq.com');
    expect(url.searchParams.get('utm_source')).toBe('3jnfund');
    const token = url.searchParams.get('handoff')!;
    expect(token.length).toBeGreaterThan(20);

    const read = (key?: string) => fetch(`${BASE}/api/v1/partners/nichefinder/handoff/${token}`, { headers: key ? { Authorization: `Bearer ${key}` } : {} });
    expect((await read()).status).toBe(401);
    expect((await read('wrong-key')).status).toBe(401);
    const ok = await read(KEY);
    expect(ok.status).toBe(200);
    const pack = await ok.json();
    expect(pack.source).toBe('3jnfund');
    expect(pack.business.country).toBe('Ghana');
    expect(pack.raise).toMatchObject({ dealType: 'equity', raised: 42000, investors: 37 });
    expect(pack.plan.useOfFunds).toContain('Cold rooms');
    expect(pack.founder.email).toBe(owner.user.email);
    // Only the token's hash is stored.
    const [row] = await sql(`select token_hash, read_count from partner_handoffs where project_id = $1`, [id]);
    expect(row.token_hash).not.toBe(token);
    expect(row.read_count).toBe(1);

    // The founder can download the same pack.
    const dl = await owner.c.get(`/api/v1/partners/nichefinder/pack?projectId=${id}`);
    expect(dl.status).toBe(200);
    expect(dl.data.business.name).toBe(pack.business.name);

    // Expired links are refused.
    await sql(`update partner_handoffs set expires_at = now() - interval '1 day' where project_id = $1`, [id]);
    expect((await read(KEY)).status).toBe(410);
    expect((await new Client().get(`/api/v1/partners/nichefinder/handoff/not-a-real-token-value-xx`)).status).toBe(401);
  });

  it('connects from Niche Finder, shows the connection, and stops sharing when the founder disconnects', async () => {
    const { owner, id } = await fundedRaise();
    // No raise has reached its goal yet: nothing to connect.
    expect((await owner.c.get('/api/v1/partners/nichefinder/handoff')).data.raises).toEqual([]);
    await sql(`update projects set status = 'FUNDED', outcome = 'SUCCESS', raised_amount = 42000 where id = $1`, [id]);

    // Niche Finder's return address is checked: only its own https site.
    const good = 'https://app.nichefinderhq.com/connect/3jnfund/callback';
    const check = await owner.c.get(`/api/v1/partners/nichefinder/handoff?returnTo=${encodeURIComponent(good)}`);
    expect(check.data.returnToValid).toBe(true);
    expect(check.data.raises).toMatchObject([{ projectId: id, connected: false }]);
    for (const bad of ['https://evil.example.com/cb', 'http://nichefinderhq.com/cb', 'https://nichefinderhq.com.evil.io/cb', 'javascript:alert(1)']) {
      expect((await owner.c.post('/api/v1/partners/nichefinder/handoff', { projectId: id, returnTo: bad, state: 'x' })).status).toBe(400);
    }

    // Started from Niche Finder: the founder goes back there with the token and Niche Finder's state.
    const first = await owner.c.post('/api/v1/partners/nichefinder/handoff', { projectId: id, returnTo: good, state: 'nf-state-123' });
    expect(first.status).toBe(200);
    const back = new URL(first.data.url);
    expect(`${back.origin}${back.pathname}`).toBe(good);
    expect(back.searchParams.get('state')).toBe('nf-state-123');
    const token1 = back.searchParams.get('handoff')!;
    const read = (token: string) => fetch(`${BASE}/api/v1/partners/nichefinder/handoff/${token}`, { headers: { Authorization: `Bearer ${KEY}` } });
    expect((await read(token1)).status).toBe(200);
    // Later reads get the latest data (a connection, not a one-off copy).
    expect((await read(token1)).status).toBe(200);
    const status = (await owner.c.get('/api/v1/partners/nichefinder/handoff')).data.raises[0];
    expect(status).toMatchObject({ connected: true, linkedByNicheFinder: true });
    expect(status.lastSyncedAt).toBeTruthy();

    // Connecting again replaces the old link.
    const second = await owner.c.post('/api/v1/partners/nichefinder/handoff', { projectId: id });
    const token2 = new URL(second.data.url).searchParams.get('handoff')!;
    expect((await read(token1)).status).toBe(410);
    expect((await read(token2)).status).toBe(200);

    // Disconnect: Niche Finder can no longer read the raise.
    const off = await owner.c.req('DELETE', `/api/v1/partners/nichefinder/handoff?projectId=${id}`);
    expect(off.data.disconnected).toBe(1);
    const gone = await read(token2);
    expect(gone.status).toBe(410);
    expect((await gone.json()).code).toBe('DISCONNECTED');
    expect((await owner.c.get('/api/v1/partners/nichefinder/handoff')).data.raises[0].connected).toBe(false);
  });
});

describe('changes requested: fix it with AI, then resubmit', () => {
  it('revises the raise to answer the feedback, charges only the founder, and keeps it for the founder to resubmit', async () => {
    const { owner, id } = await fundedRaise();
    // Not sent back for changes: nothing to revise.
    expect((await owner.c.post(`/api/v1/projects/${id}/revise`, {})).status).toBe(409);
    await sql(`update projects set status = 'REVISION_REQUESTED', review_notes = 'Investors cannot tell if they get 5% or 30%.' where id = $1`, [id]);

    // Someone else cannot revise it.
    const other = await signup('PROJECT_OWNER');
    expect((await other.c.post(`/api/v1/projects/${id}/revise`, {})).status).toBe(404);

    // 150 credits; the welcome 100 are not enough.
    expect((await owner.c.post(`/api/v1/projects/${id}/revise`, {})).data.code).toBe('INSUFFICIENT_CREDITS');
    await sql(`update users set acu_promo_balance = 200 where id = $1`, [owner.user.id]);

    // It runs in the background: the page starts it, then checks on it until it is saved.
    const start = await owner.c.post(`/api/v1/projects/${id}/revise`, {});
    expect(start.status).toBe(200);
    expect(['RUNNING', 'DONE']).toContain(start.data.status);
    // Pressing again while it works does not start (or charge for) a second one.
    const again = await owner.c.post(`/api/v1/projects/${id}/revise`, {});
    if (again.data.status === 'RUNNING') expect(again.data.id).toBe(start.data.id);
    let r = start;
    for (let i = 0; i < 100 && r.data.status === 'RUNNING'; i++) {
      await new Promise((res) => setTimeout(res, 100));
      r = await owner.c.get(`/api/v1/projects/${id}/revise`);
    }
    expect(r.data.status).toBe('DONE');
    expect([r.data.partsDone, r.data.partsTotal]).toEqual([5, 5]);
    expect(r.data.creditsCharged).toBe(150);
    expect(r.data.founderToDo).toEqual(['The company that will issue the shares.']);
    expect((await owner.c.get('/api/v1/wallet')).data.balance.total).toBe(50);

    // Saved as the founder's draft (not submitted), with one consistent offer and the founder's to-do marked.
    const p = (await owner.c.get(`/api/v1/projects/${id}`)).data;
    expect(p.status).toBe('REVISION_REQUESTED');
    expect(p.equityOffered).toBe(10);
    expect(p.campaignShortPitch).toContain('10%');
    expect(p.campaignFullPitch).toContain('[Founder to confirm');
    expect(p.minimumFundingThreshold).toBe(Math.ceil(p.fundingTarget * 0.8));
  });

  it('carries on a revision the server cut off from the parts already written, and charges once', async () => {
    const { owner, id } = await fundedRaise();
    await sql(`update projects set status = 'REVISION_REQUESTED', review_notes = 'Say what investors get.' where id = $1`, [id]);
    await sql(`update users set acu_promo_balance = 200 where id = $1`, [owner.user.id]);
    // A run cut off after writing the offer and the story: its lease ran out with two parts kept.
    const kept = { changes: ['Kept from the first request.'], founderToDo: [] };
    const terms = { fundingType: 'Equity', fundingRequestAmount: 40000, minimumInvestmentAmount: 50, successThresholdPct: 80, campaignDurationDays: 60, equityOffered: 10, profitShareOffered: 0, royaltyRepaymentCap: 1.5, royaltyTermMonths: 48, royaltyPayoutFrequency: 'QUARTERLY', royaltyPayoutBasis: 'NET_COLLECTED_REVENUE', royaltyCommencementMonths: 0, useOfFunds: 'Cold rooms 60%, solar 30%, working capital 10%.', ...kept };
    const story = { fullDescription: 'Kept description of the cold store.', campaignRiskNote: 'Capital at risk.', shortSummary: 'Cold rooms for Tema fishers.', ...kept };
    await sql(
      `insert into raise_revisions (project_id, owner_id, status, attempts, lease_until, progress) values ($1, $2, 'RUNNING', 2, now() - interval '1 minute', $3::jsonb)`,
      [id, owner.user.id, JSON.stringify({ terms, story })]
    );
    let r = await owner.c.get(`/api/v1/projects/${id}/revise`);
    expect(r.data.partsDone).toBe(2);
    for (let i = 0; i < 100 && r.data.status === 'RUNNING'; i++) {
      await new Promise((res) => setTimeout(res, 100));
      r = await owner.c.get(`/api/v1/projects/${id}/revise`);
    }
    expect(r.data.status).toBe('DONE');
    expect(r.data.changes).toContain('Kept from the first request.');
    expect((await owner.c.get(`/api/v1/projects/${id}`)).data.fullDescription).toBe('Kept description of the cold store.');
    expect((await owner.c.get('/api/v1/wallet')).data.balance.total).toBe(50);
  });
});

