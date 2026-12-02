import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { Client, signup, staff, approveKyc, sql, uploadDoc } from './helpers';

const cron = () => new Client().get('/api/v1/agents/cron', { Authorization: 'Bearer test-cron-secret' });

async function fundedRaise(type: 'Equity' | 'Royalty' = 'Equity') {
  const admin = await staff('ADMIN');
  const owner = await signup('PROJECT_OWNER');
  await approveKyc(owner.user.id);
  // One person may hold at most 2.5/49 of a revenue pool, so the royalty raise closes at its minimum after its end date.
  const terms = type === 'Equity' ? { equityOffered: 10 } : { profitShareOffered: 10, royaltyRepaymentCap: 1.5, royaltyTermMonths: 36, royaltyPayoutFrequency: 'QUARTERLY', minimumFundingThreshold: 400 };
  const amount = type === 'Equity' ? 525 : 100;
  const p = await owner.c.post('/api/v1/projects', {
    title: `Docs ${Math.random().toString(36).slice(2, 7)}`, category: 'Energy', location: 'DR Congo', investmentStage: 'Seed', fundingType: type,
    minimumInvestmentAmount: 100, fundingRequestAmount: 2000, useOfFunds: 'Solar kits for 40 shops.', founderDeclaration: true, riskDisclosureAccepted: true, termsAccepted: true, status: 'PENDING_REVIEW', ...terms,
  });
  expect(p.status).toBe(201);
  expect((await admin.c.post(`/api/v1/admin/projects/${p.data.id}/decision`, { decision: 'LIVE' })).status).toBe(200);
  const investors = [];
  for (let i = 0; i < 4; i++) {
    const inv = await signup('INVESTOR');
    await approveKyc(inv.user.id);
    expect((await inv.c.post('/api/v1/investments', { projectId: p.data.id, amount, acceptRisk: true })).status).toBe(201);
    investors.push(inv);
  }
  if (type === 'Royalty') await sql(`update projects set end_date = now() - interval '1 hour' where id = $1`, [p.data.id]);
  expect((await cron()).status).toBe(200);
  return { admin, owner, investors, project: p.data };
}

beforeAll(async () => {
  const a = await staff('ADMIN');
  await a.c.req('PUT', '/api/v1/admin/ai', { agents: { 'listing-review': { autonomy: 'recommend' } } });
});
afterAll(async () => {
  const a = await staff('ADMIN');
  await a.c.req('PUT', '/api/v1/admin/ai', { agents: { 'listing-review': { autonomy: 'auto' } } });
});

describe('document requests', () => {
  it('asks a founder for the standard company documents when a raise is submitted', async () => {
    const owner = await signup('PROJECT_OWNER');
    const p = await owner.c.post('/api/v1/projects', {
      title: `Docs ask ${Math.random().toString(36).slice(2, 7)}`, category: 'Energy', location: 'DR Congo', investmentStage: 'Seed', fundingType: 'Equity',
      minimumInvestmentAmount: 100, fundingRequestAmount: 5000, equityOffered: 10, founderDeclaration: true, riskDisclosureAccepted: true, termsAccepted: true, status: 'PENDING_REVIEW',
    });
    expect(p.status).toBe(201);
    const docs = await owner.c.get('/api/v1/documents');
    expect(docs.status).toBe(200);
    const kinds = docs.data.requests.map((r: any) => r.kind);
    expect(kinds).toEqual(expect.arrayContaining(['INCORPORATION', 'STATUTES', 'DIRECTORS_UBO', 'FINANCIAL_STATEMENTS', 'BANK_STATEMENT', 'TAX_CERTIFICATE']));
    expect(docs.data.requests.find((r: any) => r.kind === 'TAX_CERTIFICATE').required).toBe(false);
    expect(docs.data.requests.every((r: any) => r.status === 'REQUESTED' && r.dueAt)).toBe(true);
    const notes = await owner.c.get('/api/v1/notifications');
    expect(notes.data.some((n: any) => n.title === 'Company documents needed')).toBe(true);
  });

  it('lets staff ask anyone for a document, check it, send it back and accept the new upload', async () => {
    const admin = await staff('COMPLIANCE_OFFICER');
    const user = await signup('INVESTOR');
    const other = await signup('INVESTOR');

    // Only staff can ask, and the user must exist.
    expect((await user.c.post('/api/v1/admin/documents', { email: user.email, kind: 'SOURCE_OF_FUNDS' })).status).toBe(403);
    expect((await admin.c.post('/api/v1/admin/documents', { email: 'nobody@test.local', kind: 'SOURCE_OF_FUNDS' })).status).toBe(404);
    const created = await admin.c.post('/api/v1/admin/documents', { email: user.email.toUpperCase(), kind: 'SOURCE_OF_FUNDS', message: 'Payslips for the last 3 months.', dueInDays: 7 });
    expect(created.status).toBe(201);
    const id = created.data.request.id;

    const mine = await user.c.get('/api/v1/documents');
    expect(mine.data.requests).toEqual([expect.objectContaining({ id, title: 'Source of funds', message: 'Payslips for the last 3 months.', status: 'REQUESTED' })]);
    expect((await other.c.get('/api/v1/documents')).data.requests).toEqual([]);

    // Files must belong to the user; someone else's upload is refused.
    const othersFile = await uploadDoc(other.c);
    expect((await user.c.post(`/api/v1/documents/requests/${id}/submit`, { fileIds: [othersFile] })).status).toBe(400);
    expect((await other.c.post(`/api/v1/documents/requests/${id}/submit`, { fileIds: [othersFile] })).status).toBe(404);

    const f1 = await uploadDoc(user.c);
    const sub = await user.c.post(`/api/v1/documents/requests/${id}/submit`, { fileIds: [f1], note: 'March to May.' });
    expect(sub.status).toBe(200);
    expect(sub.data.request.status).toBe('SUBMITTED');
    // The upload is private: the user and staff can open it, nobody else.
    expect((await user.c.get(`/api/v1/files/${f1}`)).status).toBe(200);
    expect((await admin.c.get(`/api/v1/files/${f1}`)).status).toBe(200);
    expect((await other.c.get(`/api/v1/files/${f1}`)).status).toBe(404);
    expect((await new Client().get(`/api/v1/files/${f1}`)).status).toBe(404);

    // Staff see it waiting and must explain a rejection.
    const queue = await admin.c.get('/api/v1/admin/documents?status=SUBMITTED');
    expect(queue.data.requests.some((r: any) => r.id === id && r.responseNote === 'March to May.' && r.files.length === 1)).toBe(true);
    expect((await admin.c.post(`/api/v1/admin/documents/requests/${id}/review`, { decision: 'REJECT' })).status).toBe(400);
    expect((await admin.c.post(`/api/v1/admin/documents/requests/${id}/review`, { decision: 'REJECT', note: 'Please include May.' })).status).toBe(200);
    const back = (await user.c.get('/api/v1/documents')).data.requests[0];
    expect(back).toMatchObject({ status: 'REJECTED', reviewNote: 'Please include May.' });
    expect((await user.c.get('/api/v1/notifications')).data.some((n: any) => n.title === 'Please upload again: Source of funds')).toBe(true);

    // Resubmit, accept; an accepted document cannot be changed or cancelled.
    const f2 = await uploadDoc(user.c);
    expect((await user.c.post(`/api/v1/documents/requests/${id}/submit`, { fileIds: [f2] })).status).toBe(200);
    expect((await admin.c.post(`/api/v1/admin/documents/requests/${id}/review`, { decision: 'ACCEPT' })).status).toBe(200);
    expect((await user.c.post(`/api/v1/documents/requests/${id}/submit`, { fileIds: [f2] })).status).toBe(409);
    expect((await admin.c.post(`/api/v1/admin/documents/requests/${id}/cancel`)).status).toBe(409);
    const logs = await sql(`select action from audit_logs where entity_id = $1 order by created_at`, [id]);
    expect(logs.map((l: any) => l.action)).toEqual(['documents.requested', 'documents.submitted', 'documents.rejected', 'documents.submitted', 'documents.accepted']);
  });
});

describe('agreements and the payout gate', () => {
  it('creates an issuer agreement and one subscription agreement per investor when an equity raise succeeds', async () => {
    const { owner, investors, project } = await fundedRaise('Equity');
    const ag = await sql(`select kind, party_id, status, template_version, content_hash, body_html from agreements where project_id = $1 order by kind`, [project.id]);
    expect(ag).toHaveLength(5);
    expect(ag.filter((a: any) => a.kind === 'ISSUER_EQUITY')).toHaveLength(1);
    expect(ag.filter((a: any) => a.kind === 'INVESTOR_SUBSCRIPTION')).toHaveLength(4);
    expect(ag.every((a: any) => a.status === 'PENDING_SIGNATURE' && /^[0-9a-f]{64}$/.test(a.content_hash))).toBe(true);
    const issuer = ag.find((a: any) => a.kind === 'ISSUER_EQUITY');
    expect(issuer.party_id).toBe(owner.user.id);
    // The text carries the deal's facts and the platform's ownership limits.
    expect(issuer.body_html).toContain('USD 2,100.00');
    expect(issuer.body_html).toContain('USD 2,000.00'); // net to the founder after the 5% fee
    expect(issuer.body_html).toMatch(/at least <strong>51%<\/strong>/);
    expect(issuer.body_html).toContain('Solar kits for 40 shops.');
    const sub = ag.find((a: any) => a.kind === 'INVESTOR_SUBSCRIPTION' && a.party_id === investors[0].user.id);
    expect(sub.body_html).toContain('USD 525.00');
    expect(sub.body_html).toContain('2.5%');

    // Running the job again does not create duplicates.
    await cron();
    expect((await sql(`select count(*)::int as n from agreements where project_id = $1`, [project.id]))[0].n).toBe(5);
  });

  it('lets each party read and sign only their own agreement, and records the signature', async () => {
    const { owner, investors, admin } = await fundedRaise('Equity');
    const mine = (await investors[0].c.get('/api/v1/documents')).data.agreements;
    expect(mine).toHaveLength(1);
    const id = mine[0].id;

    expect((await investors[1].c.get(`/api/v1/documents/agreements/${id}`)).status).toBe(404);
    expect((await investors[1].c.post(`/api/v1/documents/agreements/${id}/sign`, { fullName: 'Someone Else', agree: true })).status).toBe(404);
    expect((await owner.c.post(`/api/v1/documents/agreements/${id}/sign`, { fullName: 'Founder', agree: true })).status).toBe(404);

    const view = await investors[0].c.get(`/api/v1/documents/agreements/${id}`);
    expect(view.status).toBe(200);
    expect(view.data.agreement).toMatchObject({ status: 'PENDING_SIGNATURE', mine: true });
    expect(view.data.agreement.signerIp).toBeUndefined();

    expect((await investors[0].c.post(`/api/v1/documents/agreements/${id}/sign`, { fullName: 'Test Person' })).status).toBe(400);
    expect((await investors[0].c.post(`/api/v1/documents/agreements/${id}/sign`, { fullName: 'Te', agree: true })).status).toBe(400);
    const signed = await investors[0].c.post(`/api/v1/documents/agreements/${id}/sign`, { fullName: '  Test   Person ', agree: true }, { 'User-Agent': 'TestBrowser/1.0' });
    expect(signed.status).toBe(200);
    expect(signed.data.agreement).toMatchObject({ status: 'SIGNED', signerName: 'Test Person' });
    expect(signed.data.agreement.signatureHash).toMatch(/^[0-9a-f]{64}$/);
    expect((await investors[0].c.post(`/api/v1/documents/agreements/${id}/sign`, { fullName: 'Test Person', agree: true })).status).toBe(409);

    // Staff can see the full signature record; the printable copy shows it.
    const staffView = await admin.c.get(`/api/v1/documents/agreements/${id}`);
    expect(staffView.data.agreement).toMatchObject({ signerName: 'Test Person', signerIp: investors[0].c.ip, signerUserAgent: 'TestBrowser/1.0' });
    const print = await investors[0].c.get(`/api/v1/documents/agreements/${id}/print`);
    expect(print.status).toBe(200);
    expect(print.headers.get('content-type')).toContain('text/html');
    expect(print.data).toContain('Signature record');
    expect(print.data).toContain(signed.data.agreement.signatureHash);
    expect((await investors[1].c.get(`/api/v1/documents/agreements/${id}/print`)).status).toBe(404);
    const [log] = await sql(`select action, ip from audit_logs where entity_id = $1 and action = 'agreement.signed'`, [id]);
    expect(log.ip).toBe(investors[0].c.ip);
  });

  it('refuses to sign a text that was changed after it was created', async () => {
    const { investors } = await fundedRaise('Equity');
    const id = (await investors[0].c.get('/api/v1/documents')).data.agreements[0].id;
    await sql(`update agreements set body_html = body_html || '<p>Extra clause</p>' where id = $1`, [id]);
    const r = await investors[0].c.post(`/api/v1/documents/agreements/${id}/sign`, { fullName: 'Test Person', agree: true });
    expect(r.status).toBe(409);
    expect(r.data.code).toBe('INTEGRITY');
  });

  it('requires a verified identity to sign', async () => {
    const { investors } = await fundedRaise('Equity');
    await sql(`update users set kyc_status = 'SUBMITTED' where id = $1`, [investors[0].user.id]);
    const id = (await investors[0].c.get('/api/v1/documents')).data.agreements[0].id;
    expect((await investors[0].c.post(`/api/v1/documents/agreements/${id}/sign`, { fullName: 'Test Person', agree: true })).status).toBe(403);
  });

  it('holds the founder payout until the issuer agreement is signed and every required document is accepted', async () => {
    const { owner, admin, project } = await fundedRaise('Royalty');
    const payout = async () => (await sql('select status from payouts where project_id = $1', [project.id]))[0].status;
    expect(await payout()).toBe('WAITING_FOR_SIGNATURE');
    expect((await sql(`select kind from agreements where project_id = $1 and kind like 'ISSUER%'`, [project.id]))[0].kind).toBe('ISSUER_REVENUE_SHARE');

    // Signed, but documents still missing.
    const docs = (await owner.c.get('/api/v1/documents')).data;
    const issuer = docs.agreements.find((a: any) => a.kind === 'ISSUER_REVENUE_SHARE');
    expect((await owner.c.post(`/api/v1/documents/agreements/${issuer.id}/sign`, { fullName: 'Test Person', agree: true })).status).toBe(200);
    await cron();
    expect(await payout()).toBe('WAITING_FOR_DOCUMENTS');
    expect((await owner.c.get('/api/v1/notifications')).data.some((n: any) => n.title === 'Documents needed before your payout')).toBe(true);
    const board = await admin.c.get('/api/v1/admin/documents');
    const row = board.data.raises.find((r: any) => r.projectId === project.id);
    expect(row).toMatchObject({ total: 5, signed: 1, issuerSigned: true, payoutStatus: 'WAITING_FOR_DOCUMENTS' });
    expect(row.blockers.documents).toEqual(expect.arrayContaining(['Certificate of incorporation', 'Company bank statement']));
    expect(row.blockers.documents).not.toContain('Tax registration'); // optional

    // Upload and accept the required ones; cancel one that is not needed any more.
    const required = docs.requests.filter((r: any) => r.required);
    for (const r of required.slice(1)) {
      const f = await uploadDoc(owner.c);
      expect((await owner.c.post(`/api/v1/documents/requests/${r.id}/submit`, { fileIds: [f] })).status).toBe(200);
      expect((await admin.c.post(`/api/v1/admin/documents/requests/${r.id}/review`, { decision: 'ACCEPT' })).status).toBe(200);
    }
    await cron();
    expect(await payout()).toBe('WAITING_FOR_DOCUMENTS');
    expect((await admin.c.post(`/api/v1/admin/documents/requests/${required[0].id}/cancel`)).status).toBe(200);
    await cron();
    expect(await payout()).toBe('PAID');
  });

  it('reminds people about overdue documents and unsigned agreements', async () => {
    const { investors, owner, project } = await fundedRaise('Equity');
    await sql(`update agreements set created_at = now() - interval '4 days' where project_id = $1`, [project.id]);
    await sql(`update document_requests set due_at = now() - interval '1 day' where project_id = $1`, [project.id]);
    const r = await cron();
    expect(r.data.documents.signatureReminders).toBeGreaterThanOrEqual(5);
    expect(r.data.documents.requestReminders).toBeGreaterThanOrEqual(6);
    expect((await investors[0].c.get('/api/v1/notifications')).data.some((n: any) => n.title.startsWith('Reminder: please sign'))).toBe(true);
    expect((await owner.c.get('/api/v1/notifications')).data.some((n: any) => n.title === 'Reminder: Certificate of incorporation')).toBe(true);
    // Not again the next day.
    const again = await cron();
    expect(again.data.documents.requestReminders).toBe(0);
  });
});
