import { describe, it, expect } from 'vitest';
import { Client, signup } from './helpers';

const base = { title: 'Kigali Fresh Juices', category: 'Food & Beverage', location: 'Rwanda', fundingType: 'Equity', shortSummary: 'Fresh juice bar chain in Kigali.', fundingRequestAmount: 20000, minimumInvestmentAmount: 50, equityOffered: 10, status: 'DRAFT' };

describe('where the founder lives, where the business is based, and where it sells', () => {
  it('keeps the three apart, allows up to 5 markets or worldwide, and shows them on the raise', async () => {
    const { c } = await signup('PROJECT_OWNER');
    const p = await c.post('/api/v1/projects', { ...base, founderCountry: 'United Kingdom', tradingMarkets: ['Rwanda', 'Kenya', 'Uganda'] });
    expect(p.status).toBe(201);
    expect(p.data).toMatchObject({ location: 'Rwanda', founderCountry: 'United Kingdom', tradingMarkets: ['Rwanda', 'Kenya', 'Uganda'] });

    // More than 5 countries: refused, with the reason.
    const six = await c.post('/api/v1/projects', { ...base, title: 'Six Markets Co', tradingMarkets: ['Rwanda', 'Kenya', 'Uganda', 'Tanzania', 'Burundi', 'Ethiopia'] });
    expect(six.status).toBe(400);
    expect(six.data.error).toContain('up to 5 countries');

    // Worldwide stands on its own; duplicates are dropped.
    const ww = await c.post('/api/v1/projects', { ...base, title: 'Worldwide Co', tradingMarkets: ['Rwanda', 'Worldwide', 'Kenya'] });
    expect(ww.data.tradingMarkets).toEqual(['Worldwide']);
    const dup = await c.post('/api/v1/projects', { ...base, title: 'Dup Co', tradingMarkets: ['Kenya', 'Kenya', ' Uganda '] });
    expect(dup.data.tradingMarkets).toEqual(['Kenya', 'Uganda']);

    // The founder's preview of the raise carries all three.
    const preview = await c.get(`/api/v1/projects/${p.data.id}`);
    expect(preview.data).toMatchObject({ location: 'Rwanda', founderCountry: 'United Kingdom', tradingMarkets: ['Rwanda', 'Kenya', 'Uganda'] });
    // Drafts stay private.
    expect((await new Client().get(`/api/v1/projects/${p.data.id}`)).status).toBe(404);
  });
});
