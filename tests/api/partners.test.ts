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
});
