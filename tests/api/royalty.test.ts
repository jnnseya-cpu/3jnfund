import { describe, it, expect, beforeAll } from 'vitest';
import { Client, signup, staff, approveKyc, sql, PNG } from './helpers';

const cron = () => new Client().get('/api/v1/agents/cron', { Authorization: 'Bearer test-cron-secret' });
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function evidence(c: Client) {
  const form = new FormData();
  form.append('purpose', 'royalty_evidence');
  form.append('file', new Blob([PNG]), 'bank-statement.png');
  const r = await c.req('POST', '/api/v1/files', form);
  expect(r.status).toBe(201);
  return r.data.id as string;
}

async function periods(owner: Client, projectId: string) {
  const r = await owner.get('/api/v1/royalty/mine');
  return r.data.contracts.find((c: any) => c.projectId === projectId);
}

/** Waits for the AI auditor (runs after the response) to move a period on. */
async function waitFor(owner: Client, projectId: string, index: number, statuses: string[]) {
  for (let i = 0; i < 40; i++) {
    const p = (await periods(owner, projectId)).periods[index];
    if (statuses.includes(p.status)) return p;
    await sleep(150);
  }
  throw new Error(`period ${index} never reached ${statuses.join('/')}`);
}

describe('royalty payout engine', () => {
  let owner: Awaited<ReturnType<typeof signup>>;
  let admin: Awaited<ReturnType<typeof staff>>;
  let a: Awaited<ReturnType<typeof signup>>;
  let b: Awaited<ReturnType<typeof signup>>;
  let projectId = '';

  beforeAll(async () => {
    owner = await signup('PROJECT_OWNER');
    // The admin takes the project live below, so the listing agent only recommends here.
    const a0 = await staff('ADMIN');
    await a0.c.req('PUT', '/api/v1/admin/ai', { agents: { 'listing-review': { autonomy: 'recommend' } } });
    await approveKyc(owner.user.id);
    admin = await staff('ADMIN');
    // Spec example: £100,000 raise (95,238 requested + 5% fee), 5% of net collected revenue, 2.5x ceiling, monthly.
    const p = await owner.c.post('/api/v1/projects', {
      title: 'Royalty Engine Farm', category: 'Agriculture & AgriTech', location: 'Cameroon', investmentStage: 'Operational', fundingType: 'Royalty',
      fundingRequestAmount: 95238, minimumFundingThreshold: 1000, minimumInvestmentAmount: 1,
      profitShareOffered: 5, royaltyRepaymentCap: 2.5, royaltyTermMonths: 12, royaltyPayoutFrequency: 'MONTHLY', royaltyPayoutBasis: 'NET_COLLECTED_REVENUE',
      founderDeclaration: true, riskDisclosureAccepted: true, termsAccepted: true, status: 'PENDING_REVIEW',
    });
    expect(p.status).toBe(201);
    expect(p.data.fundingTarget).toBe(100000);
    projectId = p.data.id;
    expect((await admin.c.post(`/api/v1/admin/projects/${projectId}/decision`, { decision: 'LIVE' })).status).toBe(200);
    await admin.c.req('PUT', '/api/v1/admin/ai', { agents: { 'listing-review': { autonomy: 'auto' } } });
  });

  it('limits one person to 2.5/49 of the payout pool and creates no shares', async () => {
    a = await signup('INVESTOR');
    await approveKyc(a.user.id);
    const over = await a.c.post('/api/v1/investments', { projectId, amount: 5103, acceptRisk: true });
    expect(over.status).toBe(400);
    expect(over.data.code).toBe('INDIVIDUAL_CAP');
    expect(over.data.details.available).toBe(5102);
    expect((await a.c.post('/api/v1/investments', { projectId, amount: 1000, acceptRisk: true })).status).toBe(201); // 1% participation
    b = await signup('INVESTOR');
    await approveKyc(b.user.id);
    expect((await b.c.post('/api/v1/investments', { projectId, amount: 5000, acceptRisk: true })).status).toBe(201);
    const rows = await sql('select equity_percentage from investments where project_id = $1', [projectId]);
    expect(rows.every((r: any) => Number(r.equity_percentage) === 0)).toBe(true);
  });

  it('activates the contract when the raise closes, then opens periods and flags overdue reports', async () => {
    await sql(`update projects set end_date = now() - interval '1 day' where id = $1`, [projectId]);
    await cron();
    const [p] = await sql('select status, outcome, royalty_status from projects where id = $1', [projectId]);
    expect(p).toEqual({ status: 'FUNDED', outcome: 'SUCCESS', royalty_status: 'ACTIVE' });

    // Move the contract four months into the past so earlier periods have ended
    // (and drop the first period the close opened with today's dates).
    await sql('delete from royalty_periods where project_id = $1', [projectId]);
    await sql(`update projects set royalty_start_at = now() - interval '4 months' - interval '1 day', royalty_end_at = now() + interval '8 months' - interval '1 day' where id = $1`, [projectId]);
    const r = await cron();
    expect(r.data.royalties.periodsCreated).toBeGreaterThanOrEqual(4);
    const c = await periods(owner.c, projectId);
    expect(c.periods[0].status).toBe('OVERDUE'); // ended 3+ months ago, 30-day grace
    const notes = await owner.c.get('/api/v1/notifications');
    expect(notes.data.some((n: any) => n.title === 'Royalty report overdue')).toBe(true);
  });

  it('requires evidence, blocks approval of unreported data, and keeps approval separate from the founder', async () => {
    const c = await periods(owner.c, projectId);
    const p0 = c.periods[0];
    const noEvidence = await owner.c.post(`/api/v1/royalty/periods/${p0.id}/evidence`, { grossReceipts: 42000, deductions: 2000 });
    expect(noEvidence.data.code).toBe('EVIDENCE_REQUIRED');
    const unreported = await admin.c.post(`/api/v1/royalty/periods/${p0.id}/approve`, {});
    expect(unreported.status).toBe(409);
    expect((await owner.c.post(`/api/v1/royalty/periods/${p0.id}/approve`, {})).status).toBe(403);
    const future = c.periods[c.periods.length - 1];
    const early = await owner.c.post(`/api/v1/royalty/periods/${future.id}/evidence`, { grossReceipts: 1, evidenceFileIds: [await evidence(owner.c)] });
    expect(early.data.code).toBe('PERIOD_NOT_ENDED');
  });

  it('£40,000 eligible revenue at 5% pays the 1% holder £20, after the AI auditor approves and the founder pays', async () => {
    const p0 = (await periods(owner.c, projectId)).periods[0];
    const sub = await owner.c.post(`/api/v1/royalty/periods/${p0.id}/evidence`, { grossReceipts: 42000, deductions: 2000, evidenceFileIds: [await evidence(owner.c)], note: 'Harvest sales' });
    expect(sub.status).toBe(200);
    expect(sub.data.basisMinor).toBe('4000000');

    const payable = await waitFor(owner.c, projectId, 0, ['PAYABLE']);
    expect(payable.approvedByAgent).toBe(true);
    expect(payable.poolMinor).toBe('200000'); // £2,000 pool
    expect(payable.fundingMinor).toBe('12000'); // £20 + £100 to the two holders; the unsold pool stays with the founder

    const pay = await owner.c.post(`/api/v1/royalty/periods/${p0.id}/pay`, {});
    expect(pay.status).toBe(200);
    expect(pay.data.period.status).toBe('SETTLED');
    const ents = await sql('select investor_id, payable_minor, status from royalty_entitlements where period_id = $1', [p0.id]);
    expect(ents.find((e: any) => e.investor_id === a.user.id)).toMatchObject({ payable_minor: '2000', status: 'PAID' });
    expect(ents.find((e: any) => e.investor_id === b.user.id)).toMatchObject({ payable_minor: '10000', status: 'PAID' });

    // A duplicate payment event or second click never pays twice.
    expect((await owner.c.post(`/api/v1/royalty/periods/${p0.id}/pay`, {})).status).toBe(409);
    const [{ n }] = await sql('select count(*)::int as n from royalty_entitlements where period_id = $1', [p0.id]);
    expect(n).toBe(2);

    const dash = await a.c.get('/api/v1/dashboard/investor');
    const holding = dash.data.royalties.find((r: any) => r.projectId === projectId);
    expect(holding).toMatchObject({ paidMinor: '2000', creditedMinor: '100000', capMinor: '250000' });
  });

  it('a verified zero period settles with nothing to pay', async () => {
    const p1 = (await periods(owner.c, projectId)).periods[1];
    await owner.c.post(`/api/v1/royalty/periods/${p1.id}/evidence`, { grossReceipts: 0, deductions: 0, evidenceFileIds: [await evidence(owner.c)], note: 'Planting month, no sales' });
    const settled = await waitFor(owner.c, projectId, 1, ['SETTLED']);
    expect(settled.fundingMinor).toBe('0');
  });

  it('staff can dispute a report; the founder corrects it and it is approved', async () => {
    await admin.c.req('PUT', '/api/v1/admin/ai', { agents: { 'royalty-auditor': { autonomy: 'off' } } });
    try {
      const p2 = (await periods(owner.c, projectId)).periods[2];
      await owner.c.post(`/api/v1/royalty/periods/${p2.id}/evidence`, { grossReceipts: 1000, deductions: 900, evidenceFileIds: [await evidence(owner.c)] });
      expect((await admin.c.post(`/api/v1/royalty/periods/${p2.id}/dispute`, { reason: 'Deductions are 90% of receipts. Please attach the refund records.' })).status).toBe(200);
      expect((await periods(owner.c, projectId)).periods[2].status).toBe('DISPUTED');
      await owner.c.post(`/api/v1/royalty/periods/${p2.id}/evidence`, { grossReceipts: 1000, deductions: 100, evidenceFileIds: [await evidence(owner.c)] });
      const ok = await admin.c.post(`/api/v1/royalty/periods/${p2.id}/approve`, {});
      expect(ok.status).toBe(200);
      expect(ok.data.status).toBe('PAYABLE');
      const queue = await admin.c.get('/api/v1/admin/royalty/periods');
      expect(queue.data.periods.some((p: any) => p.id === p2.id)).toBe(true);
      await owner.c.post(`/api/v1/royalty/periods/${p2.id}/pay`, {});
    } finally {
      await admin.c.req('PUT', '/api/v1/admin/ai', { agents: { 'royalty-auditor': { autonomy: 'auto' } } });
    }
  });

  it('stops at the repayment ceiling and completes the contract', async () => {
    const p3 = (await periods(owner.c, projectId)).periods[3];
    // Revenue large enough to exhaust both holders' 2.5x ceilings in one period.
    await owner.c.post(`/api/v1/royalty/periods/${p3.id}/evidence`, { grossReceipts: 20_000_000, deductions: 0, evidenceFileIds: [await evidence(owner.c)] });
    const due = await waitFor(owner.c, projectId, 3, ['PAYABLE']);
    // Ceilings: A £2,500 - £20 - small p2 share; B £12,500 - £100 - p2 share. Exactly what remains, never more.
    const [{ before }] = await sql(`select coalesce(sum(allocated_minor),0)::text as before from royalty_entitlements where project_id = $1 and period_id <> $2`, [projectId, p3.id]);
    expect(BigInt(due.fundingMinor) + BigInt(before)).toBe(250000n + 1250000n);
    await owner.c.post(`/api/v1/royalty/periods/${p3.id}/pay`, {});
    const [p] = await sql('select royalty_status from projects where id = $1', [projectId]);
    expect(p.royalty_status).toBe('COMPLETED');
    const left = await sql(`select status from royalty_periods where project_id = $1 and index > 3`, [projectId]);
    expect(left.every((r: any) => r.status === 'NOT_REQUIRED')).toBe(true);
    const aNotes = await a.c.get('/api/v1/notifications');
    expect(aNotes.data.some((n: any) => n.title === 'Revenue-share contract complete')).toBe(true);
  });
});
