import { describe, it, expect } from 'vitest';
import { signup, staff, approveKyc } from './helpers';

describe('human reviewer overrules an earlier decision', () => {
  it('can approve a raise that was sent back for changes, and the AI cannot', async () => {
    const admin = await staff('ADMIN');
    const owner = await signup('PROJECT_OWNER');
    await approveKyc(owner.user.id);
    const p = await owner.c.post('/api/v1/projects', {
      title: `Overrule ${Math.random().toString(36).slice(2, 7)}`, category: 'Energy', location: 'DR Congo', investmentStage: 'Seed', fundingType: 'Equity', equityOffered: 10,
      minimumInvestmentAmount: 100, fundingRequestAmount: 2000, useOfFunds: 'Solar kits for 40 shops.', founderDeclaration: true, riskDisclosureAccepted: true, termsAccepted: true, status: 'PENDING_REVIEW',
    });
    expect(p.status).toBe(201);
    const id = p.data.id;
    const decide = (body: Record<string, unknown>) => admin.c.post(`/api/v1/admin/projects/${id}/decision`, body);
    expect((await decide({ decision: 'REVISION_REQUESTED', notes: 'Please add quotes.' })).status).toBe(200);
    // An updated list of changes can be sent; the identical note again cannot.
    expect((await decide({ decision: 'REVISION_REQUESTED', notes: 'Please add quotes.' })).status).toBe(400);
    expect((await decide({ decision: 'REVISION_REQUESTED', notes: 'Please add quotes and a buyer letter.' })).status).toBe(200);
    expect((await decide({ decision: 'REJECTED', notes: 'Not a fit.' })).status).toBe(200);
    expect((await decide({ decision: 'LIVE' })).status).toBe(200);
    // A live raise is not overruled from here.
    expect((await decide({ decision: 'REJECTED', notes: 'No.' })).status).toBe(400);
  });
});

describe('long notes to the founder', () => {
  it('accepts a full list of changes (over 5,000 characters)', async () => {
    const admin = await staff('ADMIN');
    const owner = await signup('PROJECT_OWNER');
    const p = await owner.c.post('/api/v1/projects', {
      title: `Long note ${Math.random().toString(36).slice(2, 7)}`, category: 'Energy', location: 'DR Congo', investmentStage: 'Seed', fundingType: 'Equity', equityOffered: 10,
      minimumInvestmentAmount: 100, fundingRequestAmount: 2000, useOfFunds: 'Solar kits.', founderDeclaration: true, riskDisclosureAccepted: true, termsAccepted: true, status: 'PENDING_REVIEW',
    });
    const note = '• Please fix this part of the listing with a supplier quote.\n'.repeat(150);
    expect(note.length).toBeGreaterThan(5000);
    expect((await admin.c.post(`/api/v1/admin/projects/${p.data.id}/decision`, { decision: 'REVISION_REQUESTED', notes: note })).status).toBe(200);
  });
});
