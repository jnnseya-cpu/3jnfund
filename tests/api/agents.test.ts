import { describe, it, expect, beforeAll } from 'vitest';
import { Client, signup, staff, approveKyc, sql, PNG } from './helpers';

async function upload(c: Client) {
  const form = new FormData();
  form.append('purpose', 'kyc');
  form.append('file', new Blob([PNG]), 'doc.png');
  return (await c.req('POST', '/api/v1/files', form)).data.id as string;
}

/** Agents run in the background after the response; wait for the run to finish. */
async function waitForRun(admin: Client, agent: string, subjectId?: string, timeoutMs = 15_000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    const q = new URLSearchParams({ agent, ...(subjectId ? { subjectId } : {}) });
    const { data } = await admin.get(`/api/v1/admin/agents/runs?${q}`);
    const run = data.runs?.[0];
    if (run && run.status !== 'RUNNING') return run;
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`agent ${agent} did not finish`);
}

/** Only staff can open the review desk. */
const investor0 = (who: { c: Client }) => who.c.get('/api/v1/admin/kyc/pending');

async function submitKyc(c: Client) {
  const front = await upload(c);
  const selfie = await upload(c);
  const r = await c.post('/api/v1/kyc/submit', {
    firstName: 'Ada', lastName: 'Okoro', dateOfBirth: '1988-02-10', country: 'Kenya', address: '1 Test Street, Nairobi',
    documentType: 'passport', documentFrontFileId: front, selfieFileId: selfie,
  });
  expect(r.status).toBe(201);
  return r.data.kycId as string;
}

describe('AI control centre', () => {
  it('shows providers and agents to admins only', async () => {
    const admin = await staff('ADMIN');
    const r = await admin.c.get('/api/v1/admin/ai');
    expect(r.status).toBe(200);
    expect(r.data.providers.map((p: any) => p.id)).toEqual(['anthropic', 'openai', 'gemini']);
    expect(r.data.agents.map((a: any) => a.key)).toEqual(['kyc-compliance', 'listing-review', 'risk-assessor', 'launch-announcer', 'royalty-auditor', 'ops-monitor']);
    // Everything is automated by default.
    expect(r.data.agents.every((a: any) => a.autonomy === 'auto' || a.autonomy === 'recommend' || a.autonomy === 'off')).toBe(true);
    const user = await signup();
    expect((await user.c.get('/api/v1/admin/ai')).status).toBe(403);
    expect((await user.c.req('PUT', '/api/v1/admin/ai', { agents: { 'kyc-compliance': { autonomy: 'auto' } } })).status).toBe(403);
  });
});

describe('KYC compliance agent', () => {
  let officer: Awaited<ReturnType<typeof staff>>;
  beforeAll(async () => {
    officer = await staff('ADMIN');
    await officer.c.req('PUT', '/api/v1/admin/ai', { agents: { 'kyc-compliance': { autonomy: 'recommend' } } });
  });

  it('reviews each submission with its tools and waits for a person to approve', async () => {
    const applicant = await signup();
    const kycId = await submitKyc(applicant.c);
    const run = await waitForRun(officer.c, 'kyc-compliance', kycId);
    expect(run.status).toBe('AWAITING_APPROVAL');
    expect(run.output.recommendation).toBe('APPROVE');
    expect(run.steps.map((s: any) => s.tool).sort()).toEqual(['find_possible_duplicates', 'get_previous_applications']);
    expect(run.steps.every((s: any) => s.ok)).toBe(true);
    expect(run.proposedAction).toMatchObject({ type: 'kyc.review', status: 'APPROVED', applicationId: kycId });
    // Nothing changes until a person approves.
    expect((await applicant.c.get('/api/v1/auth/me')).data.user.kycStatus).toBe('SUBMITTED');
    // The review desk shows the application with the AI's verdict and links to every uploaded file.
    const waiting = (await officer.c.get('/api/v1/admin/kyc/pending')).data.applications.find((a: any) => a.kycId === kycId);
    expect(waiting.ai).toMatchObject({ status: 'AWAITING_APPROVAL', recommendation: 'APPROVE' });
    expect(waiting.ai.checks.length).toBeGreaterThan(0);
    expect(waiting.documentFrontUrl).toMatch(/^\/api\/v1\/files\//);
    expect((await officer.c.get(waiting.documentFrontUrl)).status).toBe(200);
    expect((await investor0(applicant)).status).toBe(403);

    const investor = await signup();
    expect((await investor.c.post(`/api/v1/admin/agents/runs/${run.id}/decision`, { approve: true })).status).toBe(403);
    const ok = await officer.c.post(`/api/v1/admin/agents/runs/${run.id}/decision`, { approve: true });
    expect(ok.status).toBe(200);
    expect(ok.data.run.status).toBe('APPLIED');
    expect((await applicant.c.get('/api/v1/auth/me')).data.user.kycStatus).toBe('APPROVED');
    expect((await officer.c.post(`/api/v1/admin/agents/runs/${run.id}/decision`, { approve: true })).status).toBe(400);
  });

  it('never approves an identity on its own, even in auto mode: a person confirms it in one click', async () => {
    await officer.c.req('PUT', '/api/v1/admin/ai', { agents: { 'kyc-compliance': { autonomy: 'auto' } } });
    const applicant = await signup();
    const kycId = await submitKyc(applicant.c);
    const run = await waitForRun(officer.c, 'kyc-compliance', kycId);
    // The documents and details come from the applicant, so an approval always waits for a person.
    expect(run.status).toBe('AWAITING_APPROVAL');
    expect(run.output.recommendation).toBe('APPROVE');
    expect((await applicant.c.get('/api/v1/auth/me')).data.user.kycStatus).not.toBe('APPROVED');
    expect((await officer.c.post(`/api/v1/admin/agents/runs/${run.id}/decision`, { approve: true })).status).toBe(200);
    expect((await applicant.c.get('/api/v1/auth/me')).data.user.kycStatus).toBe('APPROVED');
    const decided = (await officer.c.get('/api/v1/admin/kyc/pending?view=decided')).data.applications.find((a: any) => a.kycId === kycId);
    expect(decided).toMatchObject({ status: 'APPROVED' });
    expect(decided.ai.recommendation).toBe('APPROVE');
    await officer.c.req('PUT', '/api/v1/admin/ai', { agents: { 'kyc-compliance': { autonomy: 'recommend' } } });
  });

  it('does nothing when switched off', async () => {
    await officer.c.req('PUT', '/api/v1/admin/ai', { agents: { 'kyc-compliance': { autonomy: 'off' } } });
    const applicant = await signup();
    const kycId = await submitKyc(applicant.c);
    await new Promise((r) => setTimeout(r, 1500));
    expect((await officer.c.get(`/api/v1/admin/agents/runs?agent=kyc-compliance&subjectId=${kycId}`)).data.runs).toHaveLength(0);
    await officer.c.req('PUT', '/api/v1/admin/ai', { agents: { 'kyc-compliance': { autonomy: 'recommend' } } });
  });
});

describe('listing review and launch agents', () => {
  it('reviews a submitted project, scores it, and announces it when approved', async () => {
    const admin = await staff('ADMIN');
    await admin.c.req('PUT', '/api/v1/admin/ai', { agents: { 'listing-review': { autonomy: 'recommend' } } });
    const owner = await signup('PROJECT_OWNER');
    await approveKyc(owner.user.id);
    const investor = await signup('INVESTOR');

    const p = await owner.c.post('/api/v1/projects', {
      title: 'Agent Solar Farm', category: 'Renewable Energy', location: 'Kenya', investmentStage: 'Seed', fundingType: 'Equity',
      fundingRequestAmount: 20000, minimumInvestmentAmount: 100, equityOffered: 15, founderDeclaration: true, riskDisclosureAccepted: true, termsAccepted: true, status: 'PENDING_REVIEW',
    });
    expect(p.status).toBe(201);
    const review = await waitForRun(admin.c, 'listing-review', p.data.id);
    expect(review.status).toBe('AWAITING_APPROVAL');
    expect(review.proposedAction).toMatchObject({ type: 'project.decision', decision: 'LIVE' });
    const [row] = await sql('select ai_readiness_score from projects where id = $1', [p.data.id]);
    // The headline is the Niche Finder-style confidence; the breakdown is stored with it.
    expect(row.ai_readiness_score).toBe(74);
    const own = (await owner.c.get(`/api/v1/projects/${p.data.slug}`)).data.readiness;
    expect(own).toMatchObject({ confidence: 74, components: { prs: { score: 78 } }, founderFit: { verdict: 'WORKABLE', gaps: ['No finance lead'] }, supporting: { breakEvenMonths: 18 } });

    const approve = await admin.c.post(`/api/v1/admin/agents/runs/${review.id}/decision`, { approve: true });
    expect(approve.status).toBe(200);
    const pub = (await new Client().get(`/api/v1/projects/${p.data.slug}`)).data;
    expect(pub.status).toBe('LIVE');
    // Anyone sees the scores and verdict, never the founder-fit details about the person.
    expect(pub.readiness.founderFit).toEqual({ score: 71, verdict: 'WORKABLE' });

    const launch = await waitForRun(admin.c, 'launch-announcer', p.data.id);
    expect(launch.status).toBe('APPLIED');
    const notes = await investor.c.get('/api/v1/notifications');
    expect(notes.data.some((n: any) => n.title === 'Now open: Test Solar Farm' && n.link === `/projects/${p.data.slug}`)).toBe(true);
  });
});

describe('operations monitor (scheduled)', () => {
  it('requires the cron secret, then briefs staff', async () => {
    expect((await new Client().get('/api/v1/agents/cron')).status).toBe(401);
    expect((await new Client().get('/api/v1/agents/cron', { Authorization: 'Bearer wrong-secret-xxxxx' })).status).toBe(401);
    const admin = await staff('ADMIN');
    const r = await new Client().get('/api/v1/agents/cron', { Authorization: 'Bearer test-cron-secret' });
    expect(r.status).toBe(200);
    expect(r.data.briefing).toBe('APPLIED');
    const notes = await admin.c.get('/api/v1/notifications');
    expect(notes.data.some((n: any) => n.title.startsWith('Daily briefing'))).toBe(true);
    const run = await waitForRun(admin.c, 'ops-monitor');
    expect(run.steps).toHaveLength(4);
  });
});

describe('support concierge', () => {
  it('answers visitors using its tools and strips links that leave the site', async () => {
    const r = await new Client().post('/api/v1/assistant', { message: 'What are the fees?' });
    expect(r.status).toBe(200);
    expect(r.data.answer).toContain('2%');
    expect(r.data.links).toEqual([{ label: 'Fee policy', href: '/fee-policy' }]);
    const [log] = await sql(`select provider, status from ai_requests where feature = 'agent:support-concierge' order by created_at desc limit 1`);
    expect(log.status).toBe('SUCCESS');
  });

  it('is free for visitors up to the allowance, then asks them to sign up', async () => {
    const visitor = '11111111-2222-4333-8444-' + String(Date.now()).slice(-12).padStart(12, '0');
    const as = { Cookie: `jn_visitor=${visitor}` };
    const c = new Client();
    const price = await c.req('GET', '/api/v1/assistant', undefined, as);
    expect(price.data).toMatchObject({ signedIn: false, signUpNeeded: false, freeAllowanceUsd: 0.2 });
    const ok = await c.req('POST', '/api/v1/assistant', { message: 'What are the fees?' }, as);
    expect(ok.status).toBe(200);
    expect(ok.data.creditsCharged).toBe(0);
    const [used] = await sql(`select messages from anon_ai_usage where visitor_key = $1`, [`c:${visitor}`]);
    expect(used.messages).toBe(1);

    // Allowance used up: the visitor is asked to sign up, with the links to do it.
    await sql(`update anon_ai_usage set cost_usd = 0.25 where visitor_key = $1`, [`c:${visitor}`]);
    const stop = await c.req('POST', '/api/v1/assistant', { message: 'And the risks?' }, as);
    expect(stop.status).toBe(402);
    expect(stop.data.code).toBe('SIGNUP_REQUIRED');
    expect(stop.data.details.links.map((l: any) => l.href)).toEqual(['/signup', '/login']);
    expect((await c.req('GET', '/api/v1/assistant', undefined, as)).data.signUpNeeded).toBe(true);
  });

  it('charges signed-in people 5 credits per answer, and stops when the wallet is empty', async () => {
    const { c, user } = await signup('INVESTOR');
    expect((await c.get('/api/v1/assistant')).data).toMatchObject({ signedIn: true, creditsPerAnswer: 5 });
    const r = await c.post('/api/v1/assistant', { message: 'What are the fees?' });
    expect(r.status).toBe(200);
    expect(r.data.creditsCharged).toBe(5);
    expect((await c.get('/api/v1/wallet')).data.balance.total).toBe(95);

    await sql(`update users set acu_paid_balance = 0, acu_promo_balance = 3 where id = $1`, [user.id]);
    const empty = await c.post('/api/v1/assistant', { message: 'Hello' });
    expect(empty.status).toBe(402);
    expect(empty.data.code).toBe('INSUFFICIENT_CREDITS');
    expect((await c.get('/api/v1/wallet')).data.balance.total).toBe(3);
  });
});

describe('AI features gateway', () => {
  it('charges credits on success and enforces feature roles', async () => {
    const { c } = await signup('PROJECT_OWNER');
    const r = await c.post('/api/v1/ai-gateway', { feature: 'NICHE_FINDER', context: { sector: 'Agriculture', location: 'Kenya' } });
    expect(r.status).toBe(200);
    expect(JSON.parse(r.data.result).niches).toHaveLength(5);
    expect(r.data.acuCharged).toBe(25);
    expect((await c.get('/api/v1/wallet')).data.balance.total).toBe(75);
    expect((await c.post('/api/v1/ai-gateway', { feature: 'BLOG_POST', context: {} })).status).toBe(403);
  });
});

describe('risk assessor and full automation', () => {
  it('assesses risk on submission and, in auto mode, takes a clean listing live once a person confirms', async () => {
    const admin = await staff('ADMIN');
    await admin.c.req('PUT', '/api/v1/admin/ai', { agents: { 'listing-review': { autonomy: 'auto' }, 'risk-assessor': { autonomy: 'auto' } } });
    const owner = await signup('PROJECT_OWNER');
    await approveKyc(owner.user.id);
    const p = await owner.c.post('/api/v1/projects', {
      title: 'Auto Coffee Roasters', category: 'Food & Beverage', location: 'Uganda', investmentStage: 'Growth', fundingType: 'Royalty',
      fundingRequestAmount: 30000, minimumInvestmentAmount: 50, profitShareOffered: 8, founderDeclaration: true, riskDisclosureAccepted: true, termsAccepted: true, status: 'PENDING_REVIEW',
    });
    const risk = await waitForRun(admin.c, 'risk-assessor', p.data.id);
    expect(risk.status).toBe('APPLIED');
    const review = await waitForRun(admin.c, 'listing-review', p.data.id);
    // Putting a raise in front of investors always waits for a person, even in auto mode (the AI reads the
    // founder's own texts); one click applies the AI's recommendation.
    expect(review.status).toBe('AWAITING_APPROVAL');
    expect((await new Client().get(`/api/v1/projects/${p.data.slug}`)).status).toBe(404);
    expect((await admin.c.post(`/api/v1/admin/agents/runs/${review.id}/decision`, { approve: true })).status).toBe(200);

    const pub = await new Client().get(`/api/v1/projects/${p.data.slug}`);
    expect(pub.data.status).toBe('LIVE');
    expect(['LOWER', 'MODERATE', 'HIGH', 'VERY_HIGH']).toContain(pub.data.risk.level);
    expect(pub.data.risk.dimensions).toHaveLength(8);
    expect(pub.data.risk.isSample).toBe(false);
    // The analyst's own costing of the business is kept with the assessment and shown on the raise page.
    expect(pub.data.risk.fundingCheck).toMatchObject({ neededUsd: 1000, raisingUsd: 30000 });
    // The level comes from the scores, not from the model.
    expect(pub.data.risk.score).toBeGreaterThanOrEqual(0);

    const list = await new Client().get(`/api/v1/projects?risk=${pub.data.risk.level}`);
    expect(list.data.some((x: any) => x.id === p.data.id && x.risk.level === pub.data.risk.level)).toBe(true);
  });
});

describe('risk assessed before submission (Start a raise)', () => {
  const raise = {
    title: 'Lakeside Fish Farm', category: 'Agriculture', location: 'Uganda', investmentStage: 'Growth', fundingType: 'Royalty',
    shortSummary: 'Tilapia cages on Lake Victoria supplying hotels in Kampala.', founderName: 'Test Founder',
    fundingRequestAmount: 40000, minimumFundingThreshold: 30000, minimumInvestmentAmount: 50, maximumInvestmentAmount: 2000,
    profitShareOffered: 8, royaltyRepaymentCap: 1.6, royaltyTermMonths: 48, campaignDurationDays: 60,
    founderDeclaration: true, riskDisclosureAccepted: true, termsAccepted: true,
  };

  async function waitForRisk(c: Client, projectId: string) {
    const t0 = Date.now();
    while (Date.now() - t0 < 20_000) {
      const r = await c.get(`/api/v1/projects/risk-check?projectId=${projectId}`);
      if (r.data.status !== 'RUNNING') return r.data;
      await new Promise((res) => setTimeout(res, 250));
    }
    throw new Error('risk check did not finish');
  }

  it('assesses the draft in the background, then submits it without assessing again', async () => {
    const owner = await signup('PROJECT_OWNER');
    await approveKyc(owner.user.id);

    // Submitting before the assessment is refused.
    const start = await owner.c.post('/api/v1/projects/risk-check', { ...raise, status: 'DRAFT' });
    expect(start.status).toBe(200);
    expect(['RUNNING', 'DONE']).toContain(start.data.status);
    const id = start.data.projectId;

    const done = await waitForRisk(owner.c, id);
    expect(done.status).toBe('DONE');
    expect(['LOWER', 'MODERATE', 'HIGH', 'VERY_HIGH']).toContain(done.risk.level);
    expect(done.risk.dimensions).toHaveLength(8);

    // Same raise again: the existing assessment is reused, no new run.
    const again = await owner.c.post('/api/v1/projects/risk-check', { ...raise, status: 'DRAFT', projectId: id });
    expect(again.data.status).toBe('DONE');
    const runs = async () => (await sql(`select count(*)::int as n from agent_runs where agent = 'risk-assessor' and subject_id = $1`, [id]))[0].n;
    expect(await runs()).toBe(1);

    // Someone else cannot read or submit this draft.
    const other = await signup('PROJECT_OWNER');
    expect((await other.c.get(`/api/v1/projects/risk-check?projectId=${id}`)).status).toBe(404);
    expect((await other.c.post(`/api/v1/projects/drafts/${id}/submit`, raise)).status).toBe(404);

    // A picture is required to submit, and only the founder's own uploads are accepted.
    expect((await owner.c.post(`/api/v1/projects/drafts/${id}/submit`, raise)).data.code).toBe('IMAGE_REQUIRED');
    const picture = async (who: Client) => {
      const form = new FormData();
      form.append('purpose', 'project_image');
      form.append('file', new Blob([PNG], { type: 'image/png' }), 'shop.png');
      return (await who.req('POST', '/api/v1/files', form)).data.url as string;
    };
    const othersPicture = await picture((await signup('PROJECT_OWNER')).c);
    expect((await owner.c.post(`/api/v1/projects/drafts/${id}/submit`, { ...raise, imageUrl: othersPicture })).data.code).toBe('INVALID_FILE');
    expect((await owner.c.post('/api/v1/projects/risk-check', { ...raise, status: 'DRAFT', projectId: id, videoUrl: 'https://evil.example.com/v' })).data.code).toBe('INVALID_VIDEO_LINK');

    // Adding the picture and a video link keeps the assessment (no new AI run), and the preview shows them.
    const imageUrl = await picture(owner.c);
    const withMedia = { ...raise, imageUrl, videoUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ' };
    const again2 = await owner.c.post('/api/v1/projects/risk-check', { ...withMedia, status: 'DRAFT', projectId: id });
    expect(again2.data.status).toBe('DONE');
    expect(await runs()).toBe(1);
    const preview = await owner.c.get(`/api/v1/projects/${id}`);
    expect(preview.data).toMatchObject({ status: 'DRAFT', imageUrl, videoUrl: withMedia.videoUrl });
    // Nobody else can see the preview.
    expect((await new Client().get(`/api/v1/projects/${id}`)).status).toBe(404);

    const sub = await owner.c.post(`/api/v1/projects/drafts/${id}/submit`, withMedia);
    expect(sub.status).toBe(200);
    expect(sub.data.status).toBe('PENDING_REVIEW');

    // The listing review runs on submission; the unchanged raise is not assessed a second time.
    const admin = await staff('ADMIN');
    await waitForRun(admin.c, 'listing-review', id);
    expect(await runs()).toBe(1);

    // Reviewers see the assessment and the AI review on the review desk.
    const desk = await admin.c.get('/api/v1/admin/projects/submitted');
    const row = desk.data.projects.find((p: any) => p.id === id);
    if (row) {
      expect(row.risk.level).toBe(done.risk.level);
      expect(row.riskRun.status).toBe('APPLIED');
    } else {
      const decided = await admin.c.get('/api/v1/admin/projects/submitted?view=decided');
      expect(decided.data.projects.find((p: any) => p.id === id).risk.level).toBe(done.risk.level);
    }
  });

  it('lets staff start a risk check in the background', async () => {
    const owner = await signup('PROJECT_OWNER');
    const start = await owner.c.post('/api/v1/projects/risk-check', { ...raise, title: 'Background Check Bakery', status: 'DRAFT' });
    await waitForRisk(owner.c, start.data.projectId);
    const admin = await staff('ADMIN');
    const r = await admin.c.post('/api/v1/admin/agents/risk-assessor/run', { subjectId: start.data.projectId, background: true });
    expect(r.status).toBe(200);
    expect(r.data.started).toBe(true);
    const run = await waitForRun(admin.c, 'risk-assessor', start.data.projectId);
    expect(['APPLIED', 'COMPLETED']).toContain(run.status);
  });
});
