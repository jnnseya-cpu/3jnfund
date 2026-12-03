import { describe, it, expect } from 'vitest';
import { signup, sql } from './helpers';

const SUMMARY =
  'C-Recycle is building a plastic recycling business in Kinshasa, DRC. Reverse vending machines refund bottle deposits, and C-Recycle turns the collected plastic into pellets and finished goods. The company seeks US$2 million for a 15% equity stake.';

async function founder() {
  const f = await signup('PROJECT_OWNER');
  await sql(`update users set acu_promo_balance = 1000 where id = $1`, [f.user.id]);
  return f;
}
const run = async (c: Awaited<ReturnType<typeof founder>>['c'], extra: Record<string, unknown> = {}) => {
  const r = await c.post('/api/v1/ai-gateway', {
    feature: 'RAISE_AUTOPILOT',
    context: { title: 'C-Recycle', category: 'Industry & Manufacturing', location: 'Congo (DRC)', shortSummary: SUMMARY, ...extra },
  });
  expect(r.status).toBe(200);
  return JSON.parse(r.data.result);
};

describe('raise autopilot', () => {
  it('uses the amount, deal type and stake the founder wrote, whatever the AI suggests', async () => {
    const { c } = await founder();
    // The scripted AI answers $40,000 for 10%: the founder's own words win.
    const d = await run(c);
    expect(d).toMatchObject({ fundingType: 'Equity', fundingRequestAmount: 2_000_000, equityOffered: 15 });
    expect(d.useOfFunds.length).toBeGreaterThan(10);
    expect(d.campaignFullPitch.length).toBeGreaterThan(10);
  });

  it('lets a figure the founder typed in the form win over the summary, exactly', async () => {
    const { c } = await founder();
    const d = await run(c, { fundingType: 'Equity', fundingRequestAmount: 1_500_000, equityOffered: 12 });
    expect(d).toMatchObject({ fundingRequestAmount: 1_500_000, equityOffered: 12, notices: [] });
  });

  it('costs the full business: with no amount from the founder the raise is the full cost, and a smaller founder amount is flagged', async () => {
    const { c } = await founder();
    const plain = 'C-Recycle is building a plastic recycling business in Kinshasa, DRC, turning collected bottles into pellets.';
    // The scripted costing adds up to US$40,000: that is the amount, not a smaller guess.
    const own = await run(c, { shortSummary: plain });
    expect(own).toMatchObject({ fundingRequestAmount: 40_000, scopeGap: null });
    expect(own.budget).toBeUndefined();
    // The chart numbers come with the texts: the split adds up to the amount, milestones in order.
    expect(own.visuals.useOfFunds.reduce((a: number, i: { amountUsd: number }) => a + i.amountUsd, 0)).toBe(40_000);
    expect(own.visuals.years).toHaveLength(3);
    expect(own.visuals.businessFlow.length).toBeGreaterThanOrEqual(3);
    expect(own.visuals.milestones.map((m: { month: number }) => m.month)).toEqual([1, 6]);
    expect(own.visuals.scope).toMatchObject({ neededUsd: 40_000 });

    // Saved with the raise and returned with it; malformed chart data is dropped instead of failing the raise.
    const draft = await c.post('/api/v1/projects', {
      title: 'C-Recycle', category: 'Energy & Environment', location: 'Kenya', investmentStage: 'Seed', fundingType: 'Equity',
      shortSummary: plain, fundingRequestAmount: 40_000, minimumInvestmentAmount: 50, equityOffered: 10, status: 'DRAFT', visuals: own.visuals,
    });
    expect(draft.status).toBe(201);
    const saved = await c.get(`/api/v1/projects/${draft.data.id ?? draft.data.project?.id}`);
    expect(saved.data.visuals).toMatchObject({ breakEvenMonth: 14, years: own.visuals.years });
    const bad = await c.post('/api/v1/projects', { title: 'Bad Charts', fundingType: 'Equity', fundingRequestAmount: 1000, equityOffered: 10, status: 'DRAFT', visuals: { years: 'lots' } });
    expect(bad.status).toBe(201);
    // The founder's US$20,000 is kept, and they are told the business they describe needs about US$40,000.
    const small = await run(c, { shortSummary: plain, fundingRequestAmount: 20_000 });
    expect(small.fundingRequestAmount).toBe(20_000);
    expect(small.scopeGap).toMatchObject({ neededUsd: 40_000, raisingUsd: 20_000 });
    expect(small.scopeGap.items).toHaveLength(3);
  });

  it('keeps every term the founder gave, and says plainly when a platform rule changed one', async () => {
    const { c } = await founder();
    const d = await run(c, {
      shortSummary: 'C-Recycle recycles plastic in Kinshasa, DRC. The company seeks US$2 million for a 60% equity stake.',
      founderFields: { minimumInvestmentAmount: 5000, minimumFundingThreshold: 30, campaignDurationDays: 120, useOfFunds: 'Machines 50%, collection points 30%, working capital 20%.' },
      founderNotes: 'We sold 40 tonnes of pellets last year.',
    });
    // The AI suggested a $50 minimum and 80% (the scripted answer): the founder's own values win.
    expect(d).toMatchObject({ fundingRequestAmount: 2_000_000, minimumInvestmentAmount: 5000, minimumFundingThreshold: 30 });
    // 60% and 120 days break the platform rules: the nearest allowed values are used and the founder is told.
    expect(d.equityOffered).toBe(49);
    expect(d.campaignDurationDays).toBe(90);
    expect(d.notices).toEqual(expect.arrayContaining([
      expect.objectContaining({ field: 'equityOffered', stated: 60, used: 49 }),
      expect.objectContaining({ field: 'campaignDurationDays', stated: 120, used: 90 }),
    ]));
    expect(d.notices).toHaveLength(2);
  });
});

describe('raise autopilot research started early', () => {
  const count = async (feature: string) => Number((await sql(`select count(*)::int as n from ai_requests where feature = $1`, [feature]))[0].n);

  it('researches once while the founder is on step 1, then writes the raise in parts from that research', async () => {
    const { c } = await founder();
    const business = { title: `Early ${Date.now()}`, category: 'Industry & Manufacturing', location: 'Congo (DRC)', shortSummary: SUMMARY };
    const research0 = await count('raise-autopilot:research');
    const writes0 = await count('raise-autopilot');

    const early = await c.post('/api/v1/ai-gateway', { feature: 'RAISE_AUTOPILOT_RESEARCH', context: business });
    expect(early.status).toBe(200);
    expect(JSON.parse(early.data.result)).toMatchObject({ ready: true });
    expect(await count('raise-autopilot:research')).toBe(research0 + 1);

    // The autopilot reuses that research (no second search), and the founder's profile does not change it.
    const r = await c.post('/api/v1/ai-gateway', { feature: 'RAISE_AUTOPILOT', context: { ...business, founderProfile: 'Ten years running recycling collection in Kinshasa.' } });
    expect(r.status).toBe(200);
    const d = JSON.parse(r.data.result);
    expect(d).toMatchObject({ fundingType: 'Equity', fundingRequestAmount: 2_000_000, equityOffered: 15 });
    for (const k of ['fullDescription', 'useOfFunds', 'revenueForecast', 'campaignHeadline', 'campaignFullPitch', 'investorFaq', 'campaignRiskNote']) expect(d[k], k).toBeTruthy();
    expect(await count('raise-autopilot:research')).toBe(research0 + 1);
    // Reading what the founder wrote, then five parts: terms and story together, then forecasts, pitch and FAQ together.
    expect(await count('raise-autopilot')).toBe(writes0 + 6);
  });

  it('is free but only for founders who can pay for the autopilot', async () => {
    const f = await signup('PROJECT_OWNER');
    await sql(`update users set acu_promo_balance = 0, acu_paid_balance = 0 where id = $1`, [f.user.id]);
    const r = await f.c.post('/api/v1/ai-gateway', { feature: 'RAISE_AUTOPILOT_RESEARCH', context: { title: 'X', category: 'Industry & Manufacturing', location: 'Congo (DRC)', shortSummary: SUMMARY } });
    expect(r.status).toBe(402);
  });
});

describe('charts for raises saved without them', () => {
  it('takes the figures from the raise texts once, in the background', async () => {
    const { c } = await founder();
    const count = async () => Number((await sql(`select count(*)::int as n from ai_requests where feature = 'raise-visuals'`))[0].n);
    const before = await count();
    const draft = await c.post('/api/v1/projects', {
      title: 'Old Draft', category: 'Energy & Environment', location: 'Kenya', fundingType: 'Equity', fundingRequestAmount: 50_000, equityOffered: 10,
      shortSummary: 'A recycling business written before the raise page had charts, with no chart figures saved.',
      useOfFunds: 'Factory US$30,000; machines US$20,000.', revenueForecast: 'Year 1 US$10,000; year 2 US$40,000.', status: 'DRAFT',
    });
    const id = draft.data.id ?? draft.data.project?.id;
    expect((await c.get(`/api/v1/projects/${id}`)).data.visuals ?? null).toBeNull();
    let v: any = null;
    for (let i = 0; i < 40 && !v?.years?.length; i++) {
      await new Promise((r) => setTimeout(r, 250));
      v = (await c.get(`/api/v1/projects/${id}`)).data.visuals;
    }
    // Calendar years from the AI are numbered from the raise; the attempt is recorded so it is not repeated.
    expect(v.years.map((y: { year: number }) => y.year)).toEqual([1, 2]);
    expect(v.useOfFunds).toHaveLength(2);
    expect(v.breakEvenMonth).toBe(20);
    expect(v.extractedAt).toBeTruthy();
    await c.get(`/api/v1/projects/${id}`);
    await new Promise((r) => setTimeout(r, 300));
    expect(await count()).toBe(before + 1);
  });
});
