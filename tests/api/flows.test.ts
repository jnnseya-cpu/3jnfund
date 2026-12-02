import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { Client, signup, staff, approveKyc, sql, PNG } from './helpers';

async function upload(c: Client, purpose: string, bytes: Buffer = PNG, name = 'doc.png') {
  const form = new FormData();
  form.append('purpose', purpose);
  form.append('file', new Blob([bytes]), name);
  return c.req('POST', '/api/v1/files', form);
}

// These tests cover the human review path, so the listing agent only recommends here
// (otherwise it can take a verified founder's project live before the admin's decision).
beforeAll(async () => {
  const a = await staff('ADMIN');
  await a.c.req('PUT', '/api/v1/admin/ai', { agents: { 'listing-review': { autonomy: 'recommend' } } });
});
afterAll(async () => {
  const a = await staff('ADMIN');
  await a.c.req('PUT', '/api/v1/admin/ai', { agents: { 'listing-review': { autonomy: 'auto' } } });
});

describe('files', () => {
  it('accepts real images, rejects disguised files, and keeps KYC files private', async () => {
    const { c } = await signup();
    const fake = await upload(c, 'kyc', Buffer.from('<script>alert(1)</script>'), 'evil.png');
    expect(fake.status).toBe(415);

    const ok = await upload(c, 'kyc');
    expect(ok.status).toBe(201);
    expect((await c.get(ok.data.url)).status).toBe(200);

    const stranger = await signup();
    expect((await stranger.c.get(ok.data.url)).status).toBe(404);
    expect((await new Client().get(ok.data.url)).status).toBe(404);

    const admin = await staff('COMPLIANCE_OFFICER');
    expect((await admin.c.get(ok.data.url)).status).toBe(200);

    const avatar = await upload(c, 'avatar');
    expect((await new Client().get(avatar.data.url)).status).toBe(200);
  });
});

describe('identity verification (KYC)', () => {
  it('takes the address in parts and stores one full address; a town is required, a postcode is not', async () => {
    const admin = await staff('ADMIN');
    await admin.c.req('PUT', '/api/v1/admin/ai', { agents: { 'kyc-compliance': { autonomy: 'off' } } });
    const { c, user } = await signup();
    const front = await upload(c, 'kyc');
    const selfie = await upload(c, 'kyc');
    const base = { firstName: 'Amani', lastName: 'Mbuyi', dateOfBirth: '1987-04-09', country: 'Congo, Democratic Republic of the', documentType: 'passport', documentFrontFileId: front.data.id, selfieFileId: selfie.data.id };
    const noCity = await c.post('/api/v1/kyc/submit', { ...base, addressLine1: '30 Avenue du Commerce', city: '' });
    expect(noCity.status).toBe(400);
    expect(JSON.stringify(noCity.data)).toMatch(/town or city/);
    const ok = await c.post('/api/v1/kyc/submit', { ...base, addressLine1: ' 30 Avenue du Commerce ', addressLine2: 'Gombe', city: 'Kinshasa' });
    expect(ok.status).toBe(201);
    const [row] = await sql('select address from kyc_applications where user_id = $1', [user.id]);
    expect(row.address).toBe('30 Avenue du Commerce, Gombe, Kinshasa');
    await admin.c.req('PUT', '/api/v1/admin/ai', { agents: { 'kyc-compliance': { autonomy: 'auto' } } });
  });

  it('submits with own documents and is reviewed by compliance', async () => {
    // This test covers the human review path, so the KYC agent is switched off.
    const settingsAdmin = await staff('ADMIN');
    await settingsAdmin.c.req('PUT', '/api/v1/admin/ai', { agents: { 'kyc-compliance': { autonomy: 'off' } } });
    const { c, user } = await signup();
    expect((await c.get('/api/v1/kyc/status')).data.status).toBe('NOT_STARTED');

    const front = await upload(c, 'kyc');
    const selfie = await upload(c, 'kyc');
    const base = { firstName: 'Test', lastName: 'Person', dateOfBirth: '1990-04-12', country: 'Kenya', address: '12 Example Road, Nairobi', documentType: 'passport' };

    // Someone else's file cannot be used.
    const other = await signup();
    const othersFile = await upload(other.c, 'kyc');
    const steal = await c.post('/api/v1/kyc/submit', { ...base, documentFrontFileId: othersFile.data.id, selfieFileId: selfie.data.id });
    expect(steal.status).toBe(400);

    const minor = await c.post('/api/v1/kyc/submit', { ...base, dateOfBirth: '2015-01-01', documentFrontFileId: front.data.id, selfieFileId: selfie.data.id });
    expect(minor.status).toBe(400);

    const sub = await c.post('/api/v1/kyc/submit', { ...base, documentFrontFileId: front.data.id, selfieFileId: selfie.data.id });
    expect(sub.status).toBe(201);
    expect((await c.get('/api/v1/auth/me')).data.user.kycStatus).toBe('SUBMITTED');
    expect((await c.post('/api/v1/kyc/submit', { ...base, documentFrontFileId: front.data.id, selfieFileId: selfie.data.id })).status).toBe(400);

    const officer = await staff('COMPLIANCE_OFFICER');
    const pending = await officer.c.get('/api/v1/admin/kyc/pending');
    const app = pending.data.applications.find((a: any) => a.userId === user.id);
    expect(app).toBeTruthy();

    const noReason = await officer.c.patch(`/api/v1/admin/kyc/applications/${app.kycId}/review`, { status: 'REJECTED' });
    expect(noReason.status).toBe(400);
    const approve = await officer.c.patch(`/api/v1/admin/kyc/applications/${app.kycId}/review`, { status: 'APPROVED' });
    expect(approve.status).toBe(200);
    expect((await c.get('/api/v1/auth/me')).data.user.kycStatus).toBe('APPROVED');
    const notes = await c.get('/api/v1/notifications');
    expect(notes.data.some((n: any) => n.title === 'Identity verified')).toBe(true);
  });
});

describe('projects, review and investing', () => {
  let owner: Awaited<ReturnType<typeof signup>>;
  let admin: Awaited<ReturnType<typeof staff>>;
  let projectId = '';
  let slug = '';

  const project = {
    title: 'Test Solar Farm',
    category: 'Renewable Energy',
    location: 'Kenya',
    investmentStage: 'Seed',
    fundingType: 'Equity',
    currency: 'USD',
    shortSummary: 'A test solar project.',
    fundingRequestAmount: 10000,
    minimumInvestmentAmount: 100,
    maximumInvestmentAmount: 5000,
    equityOffered: 20,
    founderDeclaration: true,
    riskDisclosureAccepted: true,
    termsAccepted: true,
  };

  beforeAll(async () => {
    owner = await signup('PROJECT_OWNER');
    admin = await staff('ADMIN');
  });

  it('investors cannot create projects', async () => {
    const { c } = await signup('INVESTOR');
    expect((await c.post('/api/v1/projects', project)).status).toBe(403);
  });

  it('owners can save drafts that stay private', async () => {
    const r = await owner.c.post('/api/v1/projects', { ...project, title: 'My Draft Idea', status: 'DRAFT' });
    expect(r.status).toBe(201);
    expect(r.data.status).toBe('DRAFT');
    expect((await new Client().get(`/api/v1/projects/${r.data.slug}`)).status).toBe(404);
    expect((await owner.c.get(`/api/v1/projects/${r.data.slug}`)).status).toBe(200);
  });

  it('submission ignores client-supplied owner, status and totals', async () => {
    const r = await owner.c.post('/api/v1/projects', {
      ...project,
      status: 'PENDING_REVIEW',
      ownerId: admin.user.id,
      raisedAmount: 999999,
      investorCount: 50,
      fundingTarget: 1,
    });
    expect(r.status).toBe(201);
    expect(r.data.ownerId).toBe(owner.user.id);
    expect(r.data.status).toBe('PENDING_REVIEW');
    expect(r.data.raisedAmount).toBe(0);
    expect(r.data.investorCount).toBe(0);
    expect(r.data.fundingTarget).toBe(10500); // request + 5% success fee
    projectId = r.data.id;
    slug = r.data.slug;
  });

  it('rejects a success threshold above the target', async () => {
    const r = await owner.c.post('/api/v1/projects', { ...project, status: 'PENDING_REVIEW', minimumFundingThreshold: 20000 });
    expect(r.data.code).toBe('INVALID_THRESHOLD');
  });

  it('requires declarations before submitting', async () => {
    const r = await owner.c.post('/api/v1/projects', { ...project, status: 'PENDING_REVIEW', termsAccepted: false });
    expect(r.status).toBe(400);
  });

  it('cannot go live until the founder is verified', async () => {
    const r = await admin.c.post(`/api/v1/admin/projects/${projectId}/decision`, { decision: 'LIVE' });
    expect(r.status).toBe(400);
    expect(r.data.code).toBe('OWNER_KYC_REQUIRED');
  });

  it('goes live after approval and appears in the filtered marketplace', async () => {
    await approveKyc(owner.user.id);
    const r = await admin.c.post(`/api/v1/admin/projects/${projectId}/decision`, { decision: 'LIVE' });
    expect(r.status).toBe(200);
    expect(r.data.status).toBe('LIVE');
    expect(r.data.endDate).toBeTruthy();

    const all = await new Client().get('/api/v1/projects');
    expect(all.data.some((p: any) => p.id === projectId)).toBe(true);
    const energy = await new Client().get('/api/v1/projects?sector=energy&type=Equity&stage=Seed');
    expect(energy.data.some((p: any) => p.id === projectId)).toBe(true);
    const royalty = await new Client().get('/api/v1/projects?type=Royalty');
    expect(royalty.data.some((p: any) => p.id === projectId)).toBe(false);
    const search = await new Client().get('/api/v1/projects?q=solar%20farm');
    expect(search.data.some((p: any) => p.id === projectId)).toBe(true);
    const facets = await new Client().get('/api/v1/projects/facets');
    expect(facets.data.countries).toContain('Kenya');
  });

  it('enforces verification and investment limits', async () => {
    const inv = await signup('INVESTOR');
    const unverified = await inv.c.post('/api/v1/investments', { projectId, amount: 500, acceptRisk: true });
    expect(unverified.status).toBe(403);
    expect(unverified.data.code).toBe('KYC_REQUIRED');

    await approveKyc(inv.user.id);
    expect((await inv.c.post('/api/v1/investments', { projectId, amount: 500 })).status).toBe(400); // risk not accepted
    expect((await inv.c.post('/api/v1/investments', { projectId, amount: 50, acceptRisk: true })).data.code).toBe('BELOW_MIN');
    expect((await inv.c.post('/api/v1/investments', { projectId, amount: 6000, acceptRisk: true })).data.code).toBe('ABOVE_MAX');
    expect((await owner.c.post('/api/v1/investments', { projectId, amount: 500, acceptRisk: true })).status).toBe(400);
  });

  it('records paid investments and updates project totals once per investor', async () => {
    const inv = await signup('INVESTOR');
    await approveKyc(inv.user.id);
    const a = await inv.c.post('/api/v1/investments', { projectId, amount: 1000, acceptRisk: true });
    expect(a.status).toBe(201);
    expect(a.data.status).toBe('PAID');
    const b = await inv.c.post('/api/v1/investments', { projectId, amount: 300, acceptRisk: true });
    expect(b.status).toBe(201);

    const p = (await new Client().get(`/api/v1/projects/${slug}`)).data;
    expect(p.raisedAmount).toBe(1300);
    expect(p.investorCount).toBe(1);

    const mine = await inv.c.get('/api/v1/user/investments');
    expect(mine.data.investments).toHaveLength(2);
    expect(mine.data.investments[0].investorProcessingFeeAmount).toBe(6); // 2% of 300
    expect(mine.data.investments.every((i: any) => i.project.slug === slug)).toBe(true);
  });

  it('does not allow investing beyond the target and marks the project funded', async () => {
    // No one may own more than 2.5% of the company: 2.5/20 of the 10,500 target = 1,312 each.
    for (let i = 0; i < 7; i++) {
      const big = await signup('INVESTOR');
      await approveKyc(big.user.id);
      expect((await big.c.post('/api/v1/investments', { projectId, amount: 1312, acceptRisk: true })).status).toBe(201);
    }
    const p1 = (await new Client().get(`/api/v1/projects/${slug}`)).data;
    const remaining = p1.fundingTarget - p1.raisedAmount; // 10500 - 1300 - 9184 = 16
    expect(remaining).toBe(16);

    const c2 = await signup('INVESTOR');
    await approveKyc(c2.user.id);
    expect((await c2.c.post('/api/v1/investments', { projectId, amount: remaining + 1, acceptRisk: true })).data.code).toBe('OVER_TARGET');
    expect((await c2.c.post('/api/v1/investments', { projectId, amount: remaining, acceptRisk: true })).status).toBe(201);
    const p2 = (await new Client().get(`/api/v1/projects/${slug}`)).data;
    expect(p2.status).toBe('FUNDED');
    expect((await c2.c.post('/api/v1/investments', { projectId, amount: 100, acceptRisk: true })).data.code).toBe('NOT_OPEN');
  });

  it('shows up in admin telemetry, ledger and audit log', async () => {
    const t = await admin.c.get('/api/v1/admin/telemetry');
    expect(t.status).toBe(200);
    expect(t.data.totalInvestmentVolume).toBeGreaterThanOrEqual(10500);
    const ledger = await admin.c.get('/api/v1/admin/investments/ledger');
    expect(ledger.data.investments.length).toBeGreaterThanOrEqual(4);
    const logs = await admin.c.get('/api/v1/admin/audit/logs');
    expect(logs.data.logs.some((l: any) => l.action === 'project.live')).toBe(true);
  });
});

describe('offer types: equity share and royalty / revenue share', () => {
  const base = {
    category: 'Food & Beverage', location: 'Ghana', investmentStage: 'Seed', currency: 'USD', shortSummary: 'A test business.',
    fundingRequestAmount: 20000, minimumInvestmentAmount: 50, founderDeclaration: true, riskDisclosureAccepted: true, termsAccepted: true,
  };
  let owner: Awaited<ReturnType<typeof signup>>;
  let admin: Awaited<ReturnType<typeof staff>>;
  beforeAll(async () => {
    owner = await signup('PROJECT_OWNER');
    await approveKyc(owner.user.id);
    admin = await staff('ADMIN');
  });

  it('only accepts the two offer types', async () => {
    const r = await owner.c.post('/api/v1/projects', { ...base, title: 'Hybrid Try', fundingType: 'Hybrid', equityOffered: 10 });
    expect(r.status).toBe(400);
  });

  it('never lets a founder give away more than 49% of the company', async () => {
    const r = await owner.c.post('/api/v1/projects', { ...base, title: 'Too Much Equity', fundingType: 'Equity', equityOffered: 60, status: 'PENDING_REVIEW' });
    expect(r.status).toBe(400);
    expect(r.data.code).toBe('INVALID_TERMS');
    // Drafts are kept, but the offer is clamped to the limit.
    const d = await owner.c.post('/api/v1/projects', { ...base, title: 'Draft Equity', fundingType: 'Equity', equityOffered: 60, status: 'DRAFT' });
    expect(d.status).toBe(201);
    expect(d.data.equityOffered).toBe(49);
    expect(d.data.founderOwnershipRetained).toBe(51);
  });

  it('requires complete royalty terms and stores them', async () => {
    const missing = await owner.c.post('/api/v1/projects', { ...base, title: 'No Share', fundingType: 'Royalty', profitShareOffered: 0, status: 'PENDING_REVIEW' });
    expect(missing.data.code).toBe('INVALID_TERMS');
    const badCap = await owner.c.post('/api/v1/projects', { ...base, title: 'Bad Cap', fundingType: 'Royalty', profitShareOffered: 6, royaltyRepaymentCap: 5, status: 'PENDING_REVIEW' });
    expect(badCap.data.code).toBe('INVALID_TERMS');

    const ok = await owner.c.post('/api/v1/projects', {
      ...base, title: 'Revenue Share Bakery', fundingType: 'Royalty', equityOffered: 30, profitShareOffered: 6,
      royaltyRepaymentCap: 1.8, royaltyTermMonths: 48, royaltyPayoutFrequency: 'MONTHLY', status: 'PENDING_REVIEW',
    });
    expect(ok.status).toBe(201);
    expect(ok.data).toMatchObject({ type: 'Royalty', profitShareOffered: 6, equityOffered: 0, founderOwnershipRetained: 100, royaltyRepaymentCap: 1.8, royaltyTermMonths: 48, royaltyPayoutFrequency: 'MONTHLY' });

    expect((await admin.c.post(`/api/v1/admin/projects/${ok.data.id}/decision`, { decision: 'LIVE' })).status).toBe(200);
    const tab = await new Client().get('/api/v1/projects?type=Royalty');
    expect(tab.data.some((p: any) => p.id === ok.data.id)).toBe(true);
    expect((await new Client().get('/api/v1/projects?type=Equity')).data.some((p: any) => p.id === ok.data.id)).toBe(false);

    const inv = await signup('INVESTOR');
    await approveKyc(inv.user.id);
    const r = await inv.c.post('/api/v1/investments', { projectId: ok.data.id, amount: 1000, acceptRisk: true });
    expect(r.status).toBe(201);
  });

  it('stops any single investor owning more than 2.5% of a company', async () => {
    // 40% on offer: 2.5% of the company is 2.5/40 of the 21,000 target = 1,312.
    const p = await owner.c.post('/api/v1/projects', { ...base, title: 'Cap Table Co', fundingType: 'Equity', equityOffered: 40, status: 'PENDING_REVIEW' });
    expect((await admin.c.post(`/api/v1/admin/projects/${p.data.id}/decision`, { decision: 'LIVE' })).status).toBe(200);
    const inv = await signup('INVESTOR');
    await approveKyc(inv.user.id);
    expect((await inv.c.post('/api/v1/investments', { projectId: p.data.id, amount: 1200, acceptRisk: true })).status).toBe(201);
    const over = await inv.c.post('/api/v1/investments', { projectId: p.data.id, amount: 200, acceptRisk: true });
    expect(over.status).toBe(400);
    expect(over.data.code).toBe('INDIVIDUAL_CAP');
    expect(over.data.details.available).toBe(112);
    expect((await inv.c.post('/api/v1/investments', { projectId: p.data.id, amount: 112, acceptRisk: true })).status).toBe(201);
  });
});

describe('wallet, AI credits and drafts', () => {
  it('tops up (simulated), refuses unknown packages, and never charges for failed AI requests', async () => {
    const { c } = await signup();
    expect((await c.post('/api/v1/wallet/topup', { package_usd: 7 })).status).toBe(400);
    const top = await c.post('/api/v1/wallet/topup', { package_usd: 10 });
    expect(top.status).toBe(200);
    const w = await c.get('/api/v1/wallet');
    expect(w.data.balance.total).toBe(1100);
    expect(w.data.ledger.map((l: any) => l.type)).toEqual(['PAYMENT_CREDIT', 'WELCOME_BONUS']);
    // The buyer is told (in-app, and by email when it is set up).
    const notes = await c.get('/api/v1/notifications');
    expect(notes.data.some((n: any) => n.title === 'AI credits added' && n.description.includes('1,000'))).toBe(true);
    // Catch-up for missed card payments is open to the signed-in user, and is harmless without Stripe.
    expect((await c.post('/api/v1/wallet/reconcile')).status).toBe(200);
    expect((await new Client().post('/api/v1/wallet/reconcile')).status).toBe(401);

    // Invalid input is rejected without charging.
    const bad = await c.post('/api/v1/ai-gateway', { feature: 'NICHE_FINDER', context: {} });
    expect(bad.status).toBe(400);
    expect((await c.get('/api/v1/wallet')).data.balance.total).toBe(1100);
  });

  it('admins can grant credits; regular users cannot', async () => {
    const target = await signup();
    expect((await target.c.post('/api/v1/admin/acu/grant', { userId: target.user.id, amount_acu: 500, reason: 'self' })).status).toBe(403);
    const admin = await staff('ADMIN');
    const g = await admin.c.post('/api/v1/admin/acu/grant', { userId: target.user.id, amount_acu: 500, reason: 'Goodwill' });
    expect(g.status).toBe(200);
    expect((await target.c.get('/api/v1/wallet')).data.balance.total).toBe(600);
  });

  it('saves and reads back drafts per user', async () => {
    const { c } = await signup('PROJECT_OWNER');
    expect((await c.put('/api/v1/drafts/projectDrafts/latest', { data: { title: 'Hello' } })).status).toBe(200);
    expect((await c.get('/api/v1/drafts/projectDrafts/latest')).data.data).toEqual({ title: 'Hello' });
    const other = await signup();
    expect((await other.c.get('/api/v1/drafts/projectDrafts/latest')).data.data).toBeNull();
    expect((await c.put('/api/v1/drafts/..%2Fevil', { data: 1 })).status).toBe(400);
  });
});

describe('admin user management', () => {
  it('admins can suspend; only super admins change roles', async () => {
    const target = await signup();
    const admin = await staff('ADMIN');
    expect((await admin.c.patch(`/api/v1/admin/users/${target.user.id}`, { role: 'ADMIN' })).status).toBe(403);
    expect((await admin.c.patch(`/api/v1/admin/users/${target.user.id}`, { accountStatus: 'SUSPENDED' })).status).toBe(200);
    expect((await target.c.get('/api/v1/auth/me')).data.user).toBeNull(); // signed out everywhere

    const sup = await staff('SUPER_ADMIN');
    const r = await sup.c.patch(`/api/v1/admin/users/${target.user.id}`, { role: 'PROJECT_OWNER', accountStatus: 'ACTIVE' });
    expect(r.status).toBe(200);
    expect(r.data.user.role).toBe('PROJECT_OWNER');
    const [{ n }] = await sql(`select count(*)::int as n from audit_logs where action = 'admin.user_updated'`);
    expect(n).toBeGreaterThanOrEqual(2);
  });
});
