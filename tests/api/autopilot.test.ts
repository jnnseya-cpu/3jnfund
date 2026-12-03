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

  it('lets a figure the founder typed in the form win over the summary', async () => {
    const { c } = await founder();
    const d = await run(c, { fundingType: 'Equity', fundingRequestAmount: 1_500_000, equityOffered: 12 });
    // An amount typed in the form is a guide the AI may adjust within 25%; the stake is kept exactly.
    expect(d.fundingRequestAmount).toBeGreaterThanOrEqual(1_125_000);
    expect(d.fundingRequestAmount).toBeLessThanOrEqual(1_875_000);
    expect(d.equityOffered).toBe(12);
  });
});
