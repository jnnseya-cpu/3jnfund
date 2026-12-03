import { describe, it, expect } from 'vitest';
import { Client, signup, staff, approveKyc, sql } from './helpers';

async function liveProject(owner: Awaited<ReturnType<typeof signup>>, admin: Awaited<ReturnType<typeof staff>>, extra: Record<string, unknown> = {}) {
  const p = await owner.c.post('/api/v1/projects', {
    title: `Delete ${Math.random().toString(36).slice(2, 7)}`, category: 'Agriculture & AgriTech', location: 'Kenya', investmentStage: 'Seed', fundingType: 'Equity',
    minimumInvestmentAmount: 100, equityOffered: 10, founderDeclaration: true, riskDisclosureAccepted: true, termsAccepted: true, status: 'PENDING_REVIEW', fundingRequestAmount: 20000, ...extra,
  });
  expect(p.status).toBe(201);
  expect((await admin.c.post(`/api/v1/admin/projects/${p.data.id}/decision`, { decision: 'LIVE' })).status).toBe(200);
  return p.data;
}

describe('founders deleting their raise', () => {
  it('deletes a draft for good, and only for its owner', async () => {
    const owner = await signup('PROJECT_OWNER');
    const p = await owner.c.post('/api/v1/projects', { title: `Draft ${Math.random().toString(36).slice(2, 7)}`, status: 'DRAFT' });
    expect(p.status).toBe(201);
    const stranger = await signup('PROJECT_OWNER');
    expect((await stranger.c.req('DELETE', `/api/v1/projects/${p.data.id}`)).status).toBe(404);
    expect((await new Client().req('DELETE', `/api/v1/projects/${p.data.id}`)).status).toBe(401);
    const r = await owner.c.req('DELETE', `/api/v1/projects/${p.data.id}`);
    expect(r.status).toBe(200);
    expect(r.data).toMatchObject({ result: 'deleted', refunded: 0 });
    expect((await sql('select count(*)::int as n from projects where id = $1', [p.data.id]))[0].n).toBe(0);
  });

  it('withdraws a live raise with paid investors and refunds them', async () => {
    const admin = await staff('ADMIN');
    const owner = await signup('PROJECT_OWNER');
    await approveKyc(owner.user.id);
    const p = await liveProject(owner, admin);
    const i = await signup('INVESTOR');
    await approveKyc(i.user.id);
    expect((await i.c.post('/api/v1/investments', { projectId: p.id, amount: 500, acceptRisk: true })).status).toBe(201);

    const r = await owner.c.req('DELETE', `/api/v1/projects/${p.id}`);
    expect(r.status).toBe(200);
    expect(r.data).toMatchObject({ result: 'withdrawn', refunded: 1, refundsPending: 0 });
    const [proj] = await sql('select status, outcome, withdrawn_at from projects where id = $1', [p.id]);
    expect(proj).toMatchObject({ status: 'CLOSED', outcome: 'FAILED' });
    expect(proj.withdrawn_at).not.toBeNull();
    const invs = await sql('select status from investments where project_id = $1', [p.id]);
    expect(invs.every((x: any) => x.status === 'REFUNDED')).toBe(true);

    // Gone for the public and the founder's dashboard; still visible to the investor.
    expect((await new Client().get(`/api/v1/projects/${p.slug}`)).status).toBe(404);
    expect((await i.c.get(`/api/v1/projects/${p.slug}`)).status).toBe(200);
    const dash = await owner.c.get('/api/v1/dashboard/founder');
    expect(JSON.stringify(dash.data)).not.toContain(p.id);
    // A second delete finds nothing.
    expect((await owner.c.req('DELETE', `/api/v1/projects/${p.id}`)).status).toBe(404);
  });

  it('refuses a raise that reached its goal', async () => {
    const admin = await staff('ADMIN');
    const owner = await signup('PROJECT_OWNER');
    await approveKyc(owner.user.id);
    const p = await liveProject(owner, admin);
    await sql(`update projects set status = 'FUNDED' where id = $1`, [p.id]);
    const r = await owner.c.req('DELETE', `/api/v1/projects/${p.id}`);
    expect(r.status).toBe(409);
    expect(r.data.code ?? r.data.error?.code).toBe('FUNDED_CANNOT_DELETE');
  });

  it('lets an admin delete any founder\'s raise and tells the founder why', async () => {
    const admin = await staff('ADMIN');
    const owner = await signup('PROJECT_OWNER');
    await approveKyc(owner.user.id);
    const p = await liveProject(owner, admin);
    const i = await signup('INVESTOR');
    await approveKyc(i.user.id);
    expect((await i.c.post('/api/v1/investments', { projectId: p.id, amount: 500, acceptRisk: true })).status).toBe(201);
    const draft = await owner.c.post('/api/v1/projects', { title: `Draft ${Math.random().toString(36).slice(2, 7)}`, status: 'DRAFT' });

    // The admin sees every raise, drafts included, and can search by title.
    const all = await admin.c.get(`/api/v1/admin/projects/submitted?view=all&q=${encodeURIComponent(draft.data.title)}`);
    expect(all.data.projects.map((x: any) => x.id)).toEqual([draft.data.id]);

    // A compliance officer can look but not delete.
    const officer = await staff('COMPLIANCE_OFFICER');
    expect((await officer.c.req('DELETE', `/api/v1/projects/${draft.data.id}`)).status).toBe(404);

    expect((await admin.c.req('DELETE', `/api/v1/projects/${draft.data.id}`, { reason: 'Duplicate listing.' })).data.result).toBe('deleted');
    const r = await admin.c.req('DELETE', `/api/v1/projects/${p.id}`, { reason: 'Listing broke our rules.' });
    expect(r.data).toMatchObject({ result: 'withdrawn', refunded: 1 });
    expect((await sql('select status from investments where project_id = $1', [p.id]))[0].status).toBe('REFUNDED');

    const notes = (await owner.c.get('/api/v1/notifications')).data;
    const removed = notes.filter((n: any) => n.title === 'Your raise was removed');
    expect(removed).toHaveLength(2);
    expect(removed.some((n: any) => n.description.includes('Listing broke our rules.') && n.description.includes('refunded'))).toBe(true);
    const inv = (await i.c.get('/api/v1/notifications')).data;
    expect(inv.some((n: any) => n.title === 'Investment refunded' && n.description.includes('was withdrawn'))).toBe(true);
    const [log] = await sql(`select details from audit_logs where entity_id = $1 and action = 'project.withdrawn'`, [p.id]);
    expect(log.details).toMatchObject({ byAdmin: true, reason: 'Listing broke our rules.' });
  });

  it('lets an admin hide a funded raise from the site and show it again', async () => {
    const admin = await staff('ADMIN');
    const owner = await signup('PROJECT_OWNER');
    await approveKyc(owner.user.id);
    const p = await liveProject(owner, admin);
    const i = await signup('INVESTOR');
    await approveKyc(i.user.id);
    expect((await i.c.post('/api/v1/investments', { projectId: p.id, amount: 500, acceptRisk: true })).status).toBe(201);

    // Only a funded raise can be hidden; others are deleted instead.
    expect((await admin.c.post(`/api/v1/admin/projects/${p.id}/visibility`, { hidden: true })).data.code).toBe('NOT_FUNDED');
    await sql(`update projects set status = 'FUNDED' where id = $1`, [p.id]);
    const officer = await staff('COMPLIANCE_OFFICER');
    expect((await officer.c.post(`/api/v1/admin/projects/${p.id}/visibility`, { hidden: true })).status).toBe(403);

    const listed = async () => (await new Client().get(`/api/v1/projects?q=${encodeURIComponent(p.title)}&status=FUNDED`)).data;
    const ids = (d: any) => (Array.isArray(d) ? d : d.projects ?? []).map((x: any) => x.id);
    expect(ids(await listed())).toContain(p.id);

    const h = await admin.c.post(`/api/v1/admin/projects/${p.id}/visibility`, { hidden: true, reason: 'Paused while we check a complaint.' });
    expect(h.status).toBe(200);
    expect(ids(await listed())).not.toContain(p.id);
    expect(JSON.stringify((await new Client().get('/api/v1/sitemap')).data)).not.toContain(p.slug);
    expect((await new Client().get(`/api/v1/projects/${p.slug}`)).status).toBe(404);
    expect((await owner.c.get(`/api/v1/projects/${p.slug}`)).data.hidden).toBe(true);
    expect((await i.c.get(`/api/v1/projects/${p.slug}`)).status).toBe(200);
    // Still the founder's raise, and a funded raise still cannot be deleted.
    expect(JSON.stringify((await owner.c.get('/api/v1/dashboard/founder')).data)).toContain(p.id);
    expect((await admin.c.req('DELETE', `/api/v1/projects/${p.id}`)).status).toBe(409);
    const notes = (await owner.c.get('/api/v1/notifications')).data;
    expect(notes.some((n: any) => n.title === 'Your raise is hidden from the site' && n.description.includes('Paused while we check a complaint.'))).toBe(true);
    const all = await admin.c.get(`/api/v1/admin/projects/submitted?view=all&q=${encodeURIComponent(p.title)}`);
    expect(all.data.projects[0]).toMatchObject({ id: p.id, hidden: true });

    expect((await admin.c.post(`/api/v1/admin/projects/${p.id}/visibility`, { hidden: false })).status).toBe(200);
    expect(ids(await listed())).toContain(p.id);
    expect((await new Client().get(`/api/v1/projects/${p.slug}`)).status).toBe(200);
  });

  it('lets an admin restore a withdrawn raise as a draft', async () => {
    const admin = await staff('ADMIN');
    const owner = await signup('PROJECT_OWNER');
    await approveKyc(owner.user.id);
    const p = await liveProject(owner, admin);
    const i = await signup('INVESTOR');
    await approveKyc(i.user.id);
    expect((await i.c.post('/api/v1/investments', { projectId: p.id, amount: 500, acceptRisk: true })).status).toBe(201);
    expect((await owner.c.req('DELETE', `/api/v1/projects/${p.id}`)).data.result).toBe('withdrawn');

    // Listed for admins under "withdrawn"; a raise that was not withdrawn has nothing to restore.
    const w = await admin.c.get(`/api/v1/admin/projects/submitted?view=withdrawn&q=${encodeURIComponent(p.title)}`);
    expect(w.data.projects[0]).toMatchObject({ id: p.id, withdrawn: true });
    const other = await liveProject(owner, admin);
    expect((await admin.c.post(`/api/v1/admin/projects/${other.id}/restore`)).data.code).toBe('NOT_WITHDRAWN');
    expect((await (await staff('COMPLIANCE_OFFICER')).c.post(`/api/v1/admin/projects/${p.id}/restore`)).status).toBe(403);

    // Not while a refund is still open.
    await sql(`update investments set status = 'HELD' where project_id = $1`, [p.id]);
    expect((await admin.c.post(`/api/v1/admin/projects/${p.id}/restore`)).data.code).toBe('REFUNDS_PENDING');
    await sql(`update investments set status = 'REFUNDED' where project_id = $1`, [p.id]);

    const r = await admin.c.post(`/api/v1/admin/projects/${p.id}/restore`);
    expect(r.status).toBe(200);
    expect(r.data).toMatchObject({ status: 'DRAFT', raisedAmount: 0, investorCount: 0 });
    const [row] = await sql('select outcome, withdrawn_at, closed_at, end_date from projects where id = $1', [p.id]);
    expect(row).toEqual({ outcome: null, withdrawn_at: null, closed_at: null, end_date: null });
    expect(JSON.stringify((await owner.c.get('/api/v1/dashboard/founder')).data)).toContain(p.id);
    expect((await new Client().get(`/api/v1/projects/${p.slug}`)).status).toBe(404); // a draft again: not public
    const notes = (await owner.c.get('/api/v1/notifications')).data;
    expect(notes.some((n: any) => n.title === 'Your raise is back')).toBe(true);

  });
});
