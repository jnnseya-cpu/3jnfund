import { describe, it, expect } from 'vitest';
import { Client, signup, approveKyc, PNG, sql, staff } from './helpers';

async function upload(c: Client, purpose: string, bytes: Buffer, name: string) {
  const form = new FormData();
  form.append('purpose', purpose);
  form.append('file', new Blob([bytes]), name);
  return c.req('POST', '/api/v1/files', form);
}
// The first bytes of an MP4 file: a "ftyp" box with the isom brand.
const MP4 = Buffer.concat([Buffer.from([0, 0, 0, 0x18]), Buffer.from('ftypisom'), Buffer.alloc(64, 1)]);

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function waitFor(c: Client, id: string, statuses: string[]) {
  for (let i = 0; i < 60; i++) {
    const r = await c.get(`/api/v1/copilot/sessions/${id}`);
    if (statuses.includes(r.data.status)) return r.data;
    await sleep(150);
  }
  throw new Error(`copilot never reached ${statuses.join('/')}`);
}
const balance = async (c: Client) => (await c.get('/api/v1/wallet')).data.balance.total;

describe('AI Launch Copilot', () => {
  it('takes a founder from an idea to a live raise, charging each AI step at its tool price', async () => {
    const f = await signup('PROJECT_OWNER');
    await approveKyc(f.user.id);
    await f.c.post('/api/v1/wallet/topup', { package_usd: 10 }); // 100 welcome + 1,000
    expect(await balance(f.c)).toBe(1100);

    const start = await f.c.post('/api/v1/copilot/sessions', { mode: 'idea', country: 'Ghana', city: 'Accra', sector: 'Energy', notes: 'I trade fish at Jamestown and know the cold-chain problem well.', amountNeeded: 20000, founderName: 'Ama Owusu' });
    expect(start.status).toBe(201);
    expect(start.data.pricing.total).toBe(265); // 25 + 50 + 15 + 100 + 75

    const choose = await waitFor(f.c, start.data.id, ['CHOOSE_NICHE']);
    expect(choose.niches).toHaveLength(3);
    expect(choose.creditsSpent).toBe(25);
    expect(await balance(f.c)).toBe(1075);

    await f.c.post(`/api/v1/copilot/sessions/${start.data.id}/choose`, { index: 0 });
    const ready = await waitFor(f.c, start.data.id, ['READY']);
    expect(ready.creditsSpent).toBe(265);
    expect(await balance(f.c)).toBe(835);
    expect(ready.steps.map((s: any) => s.stage)).toEqual(['niches', 'plan', 'terms', 'projections', 'pitch', 'assemble', 'risk']);
    // Every step researched live first; only sources the research actually retrieved are kept.
    expect(ready.plan.sources).toEqual([{ title: 'Example market report', url: 'https://example.org/market-report' }]);
    expect(ready.risk.sources).toEqual([{ title: 'Example regulator guidance', url: 'https://example.org/regulator' }]);
    expect(ready.intake).toMatchObject({ sector: 'Energy', country: 'Ghana' });
    // The chosen idea is carried to the end.
    expect(ready.chosenNiche.name).toBe('Solar cold storage for fishers');
    // The risk level is assessed before submission, free of charge.
    expect(ready.risk.level).toMatch(/^(LOWER|MODERATE|HIGH|VERY_HIGH)$/);
    expect(ready.risk.dimensions.length).toBeGreaterThan(0);
    // Every figure about the money.
    expect(ready.funding).toMatchObject({ amountNeeded: 30000, successFee: 1500, totalTarget: 31500, minimumToSucceed: 25200, youReceiveIfFullyFunded: 30000, youReceiveAtMinimum: 24000, minimumInvestment: 10, maximumPerInvestor: 1607, founderKeeps: 51 });

    // The AI's terms were corrected to the platform rules.
    expect(ready.terms.type).toBe('Equity');
    expect(ready.terms.equityOffered).toBe(49); // asked for 70
    expect(ready.terms.fundingRequest).toBe(30000); // anchored to the founder's $20,000 (at most +50%)
    expect(ready.terms.minimumInvestment).toBe(10);

    const draft = (await f.c.get(`/api/v1/projects/${ready.project.slug}`)).data;
    expect(draft).toMatchObject({ status: 'DRAFT', type: 'Equity', fundingTarget: 31500, equityOffered: 49, aiReadinessScore: 72, imageUrl: '/images/projects/solar.jpg' });
    expect(draft.fullDescription).toContain('Evidence\n• Example market report: https://example.org/market-report');
    expect(draft.fullDescription).not.toContain('fabricated.example');
    expect(draft.revenueForecast).toBe('Year 1: $24k · Year 2: $52k · Year 3: $90k');
    expect(draft.useOfFunds).toBe('Solar cold room 54%, Installation 20%, Working capital 15%, Contingency 11%');
    expect(draft.maximumInvestmentAmount).toBe(1607); // 2.5% of the company: 31,500 x 2.5 / 49
    expect(draft.minimumFundingThreshold).toBe(25200); // 80% of target
    // The charts come with the raise: the money split adds up to the amount raised, and the forecast is in numbers.
    expect(draft.visuals.useOfFunds.map((u: { amountUsd: number }) => u.amountUsd).reduce((a: number, b: number) => a + b, 0)).toBe(30000);
    expect(draft.visuals.useOfFunds[0]).toEqual({ label: 'Solar cold room', amountUsd: 16200 });
    expect(draft.visuals.years.map((y: { revenueUsd: number; cashUsd: number | null }) => [y.revenueUsd, y.cashUsd])).toEqual([[24000, null], [52000, null], [90000, null]]);

    // A real picture is required; the AI's placeholder does not count.
    expect(ready.project.hasOwnImage).toBe(false);
    const decl = { founderDeclaration: true, riskDisclosureAccepted: true, termsAccepted: true };
    expect((await f.c.post(`/api/v1/copilot/sessions/${start.data.id}/submit`, decl)).data.code).toBe('IMAGE_REQUIRED');
    const pic = await upload(f.c, 'project_image', PNG, 'farm.png');
    const media = await f.c.post(`/api/v1/copilot/sessions/${start.data.id}/media`, { imageFileId: pic.data.id });
    expect(media.data.project).toMatchObject({ hasOwnImage: true, imageUrl: pic.data.url });

    // Video: only YouTube or Vimeo links, or an uploaded video file.
    expect((await f.c.post(`/api/v1/copilot/sessions/${start.data.id}/media`, { videoUrl: 'https://evil.example/v.mp4' })).data.code).toBe('INVALID_VIDEO_LINK');
    expect((await upload(f.c, 'project_video', PNG, 'not-a-video.mp4')).status).toBe(415);
    const vid = await upload(f.c, 'project_video', MP4, 'pitch.mp4');
    expect(vid.status).toBe(201);
    const ranged = await new Client().get(vid.data.url, { Range: 'bytes=0-9' });
    expect(ranged.status).toBe(206);
    expect((await f.c.post(`/api/v1/copilot/sessions/${start.data.id}/media`, { videoFileId: vid.data.id })).data.project.videoUrl).toBe(vid.data.url);
    const yt = await f.c.post(`/api/v1/copilot/sessions/${start.data.id}/media`, { videoUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ' });
    expect(yt.data.project.videoUrl).toBe('https://www.youtube.com/watch?v=dQw4w9WgXcQ');

    // The founder's one decision.
    expect((await f.c.post(`/api/v1/copilot/sessions/${start.data.id}/submit`, {})).status).toBe(400);
    const sub = await f.c.post(`/api/v1/copilot/sessions/${start.data.id}/submit`, { founderDeclaration: true, riskDisclosureAccepted: true, termsAccepted: true, edits: { title: 'CoolCatch Cold Rooms', minimumInvestmentAmount: 75, founderCountry: 'United Kingdom', tradingMarkets: ['Ghana', 'Togo'] } });
    expect(sub.status).toBe(200);
    expect(sub.data.title).toBe('CoolCatch Cold Rooms');
    // The offer changed at submission, so the texts written for the AI's terms were brought in line with it.
    expect(sub.data.minimumInvestmentAmount).toBe(75);
    // Where the founder lives and where the business sells, set on the review screen.
    expect(sub.data.founderCountry).toBe('United Kingdom');
    expect(sub.data.tradingMarkets).toEqual(['Ghana', 'Togo']);
    expect(sub.data.campaignShortPitch).toBe('Back CoolCatch from $75: aligned with the final offer.');

    // The AI reviewers assess risk and recommend the raise; a person confirms it goes live.
    const admin = await staff('ADMIN');
    let review: any = null;
    for (let i = 0; i < 80 && !review; i++) {
      review = (await admin.c.get(`/api/v1/admin/agents/runs?agent=listing-review&subjectId=${ready.project.id}`)).data.runs.find((r: any) => r.status === 'AWAITING_APPROVAL');
      if (!review) await sleep(150);
    }
    expect(review?.proposedAction).toMatchObject({ decision: 'LIVE' });
    expect((await admin.c.post(`/api/v1/admin/agents/runs/${review.id}/decision`, { approve: true })).status).toBe(200);
    let status = '';
    for (let i = 0; i < 60 && status !== 'LIVE'; i++) {
      status = (await f.c.get(`/api/v1/projects/${ready.project.slug}`)).data.status;
      if (status !== 'LIVE') await sleep(150);
    }
    expect(status).toBe('LIVE');
    expect((await f.c.get(`/api/v1/copilot/sessions/${start.data.id}`)).data.status).toBe('SUBMITTED');
  });

  it('pauses when credits run out, and continues after a top-up', async () => {
    const f = await signup('PROJECT_OWNER'); // 100 welcome credits
    const start = await f.c.post('/api/v1/copilot/sessions', {
      mode: 'existing', country: 'Kenya', sector: 'Food and beverage', amountNeeded: 15000, preferredDeal: 'Royalty',
      notes: 'Buy fish from fishers on Lake Victoria and sell it chilled to restaurants in Kisumu every morning.',
    });
    expect(start.data.pricing.total).toBe(240); // the niche finder is skipped
    expect(start.data.chosenNiche).toMatchObject({ description: expect.stringContaining('Lake Victoria'), sector: 'Food and beverage' });
    const paused = await waitFor(f.c, start.data.id, ['NEEDS_CREDITS']);
    expect(paused.stage).toBe('projections');
    expect(paused.creditsNeeded).toBe(100);
    expect(paused.creditsSpent).toBe(65);
    expect(await balance(f.c)).toBe(35);

    await f.c.post('/api/v1/wallet/topup', { package_usd: 10 });
    expect((await f.c.post(`/api/v1/copilot/sessions/${start.data.id}/continue`, {})).status).toBe(200);
    const ready = await waitFor(f.c, start.data.id, ['READY']);
    expect(ready.creditsSpent).toBe(240);
    expect(ready.terms).toMatchObject({ type: 'Royalty', revenueSharePct: 8, repaymentCap: 1.6, termMonths: 48, equityOffered: 0 });
  });

  it('carries on a run the server cut off, and stops after repeated cut-offs', async () => {
    const f = await signup('PROJECT_OWNER');
    await f.c.post('/api/v1/wallet/topup', { package_usd: 10 });
    const start = await f.c.post('/api/v1/copilot/sessions', {
      mode: 'existing', country: 'Congo (DRC)', sector: 'Construction', amountNeeded: 20000,
      notes: 'Make hollow and solid cement blocks on a rented plot in Kinshasa and sell them delivered to households and contractors.',
    });
    await waitFor(f.c, start.data.id, ['READY']);
    // As if the server stopped the request in the middle of the terms step: still "running", nobody working on it.
    await sql(`update copilot_sessions set status = 'RUNNING', stage = 'terms', lease_until = null, stage_tries = 1 where id = $1`, [start.data.id]);
    const again = await waitFor(f.c, start.data.id, ['READY']);
    expect(again.stage).toBe('done');
    // A step cut off three times is not retried forever: the founder is asked to try again.
    await sql(`update copilot_sessions set status = 'RUNNING', stage = 'terms', lease_until = null, stage_tries = 3 where id = $1`, [start.data.id]);
    const failed = await waitFor(f.c, start.data.id, ['FAILED']);
    expect(failed.error).toMatch(/cut off/);
    expect((await f.c.post(`/api/v1/copilot/sessions/${start.data.id}/continue`, {})).status).toBe(200);
    await waitFor(f.c, start.data.id, ['READY']);
  });

  it('keeps each founder’s runs private', async () => {
    const a = await signup('PROJECT_OWNER');
    const s = await a.c.post('/api/v1/copilot/sessions', { mode: 'idea', country: 'Uganda', sector: 'Agriculture', amountNeeded: 5000 });
    const b = await signup('PROJECT_OWNER');
    expect((await b.c.get(`/api/v1/copilot/sessions/${s.data.id}`)).status).toBe(404);
    const inv = await signup('INVESTOR');
    expect((await inv.c.post('/api/v1/copilot/sessions', { mode: 'idea', country: 'Uganda', sector: 'Agriculture', amountNeeded: 5000 })).status).toBe(403);
    // Skipping the niche finder needs a short description; notes are limited to 300 characters; a sector is required.
    expect((await a.c.post('/api/v1/copilot/sessions', { mode: 'existing', country: 'Uganda', sector: 'Agriculture', amountNeeded: 5000, notes: 'short' })).status).toBe(400);
    expect((await a.c.post('/api/v1/copilot/sessions', { mode: 'idea', country: 'Uganda', sector: 'Agriculture', amountNeeded: 5000, notes: 'x'.repeat(301) })).status).toBe(400);
    expect((await a.c.post('/api/v1/copilot/sessions', { mode: 'idea', country: 'Uganda', amountNeeded: 5000 })).status).toBe(400);
  });
});
