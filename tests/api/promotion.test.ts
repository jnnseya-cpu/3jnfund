import { describe, it, expect } from 'vitest';
import { Client, signup, sql, approveKyc } from './helpers';

async function liveRaise(ownerId: string) {
  const slug = `promo-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const [p] = await sql(
    `insert into projects (owner_id, slug, title, status, type, currency, funding_target, minimum_investment_amount, equity_offered, end_date)
     values ($1, $2, 'Accra Cold Storage', 'LIVE', 'Equity', 'USD', 100000, 10, 20, now() + interval '30 days') returning id`,
    [ownerId, slug]
  );
  return { id: p.id as string, slug };
}

describe('promotion kit', () => {
  it('counts visits by share channel, once per visitor, and never the founder', async () => {
    const founder = await signup('PROJECT_OWNER');
    const raise = await liveRaise(founder.user.id);

    const a = new Client();
    expect((await a.post(`/api/v1/projects/${raise.slug}/visit`, { source: 'whatsapp' })).data.counted).toBe(true);
    expect((await a.post(`/api/v1/projects/${raise.slug}/visit`, { source: 'whatsapp' })).data.counted).toBe(false); // same visitor, too soon
    expect((await new Client().post(`/api/v1/projects/${raise.slug}/visit`, { source: 'WhatsApp' })).data.counted).toBe(true);
    expect((await new Client().post(`/api/v1/projects/${raise.slug}/visit`, { source: '<script>' })).data.counted).toBe(true); // → other
    expect((await new Client().post(`/api/v1/projects/${raise.slug}/visit`, {})).data.counted).toBe(true); // → direct
    expect((await founder.c.post(`/api/v1/projects/${raise.slug}/visit`, { source: 'linkedin' })).data.counted).toBe(false);
    expect((await new Client().post('/api/v1/projects/no-such-raise/visit', { source: 'x' })).data.counted).toBe(false);

    const rows = await sql('select source, visits from raise_visits where project_id = $1 order by source', [raise.id]);
    expect(rows).toEqual([{ source: 'direct', visits: 1 }, { source: 'other', visits: 1 }, { source: 'whatsapp', visits: 2 }]);
  });

  it('credits investments to the channel that brought the investor, on the founder dashboard', async () => {
    const founder = await signup('PROJECT_OWNER');
    const raise = await liveRaise(founder.user.id);
    await new Client().post(`/api/v1/projects/${raise.slug}/visit`, { source: 'linkedin' });

    const inv = await signup('INVESTOR');
    await approveKyc(inv.user.id);
    const r = await inv.c.post('/api/v1/investments', { projectId: raise.id, amount: 250, acceptRisk: true, source: 'linkedin' });
    expect(r.status).toBe(201);
    await sql(`update investments set status = 'PAID' where id = $1`, [r.data.investmentId]);
    const [row] = await sql('select source from investments where id = $1', [r.data.investmentId]);
    expect(row.source).toBe('linkedin');

    const dash = await founder.c.get('/api/v1/dashboard/founder');
    const p = dash.data.projects.find((x: { id: string }) => x.id === raise.id);
    expect(p.channels[0]).toEqual({ source: 'linkedin', visits: 1, investors: 1, amount: 250 });

    // Another founder never sees these figures.
    const other = await signup('PROJECT_OWNER');
    expect((await other.c.get('/api/v1/dashboard/founder')).data.projects.find((x: { id: string }) => x.id === raise.id)).toBeUndefined();
  });
});
