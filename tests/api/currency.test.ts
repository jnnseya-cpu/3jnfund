import { describe, it, expect } from 'vitest';
import { Client, signup, staff } from './helpers';

describe('currencies: everything in USD, local equivalents on request', () => {
  it('publishes USD-based exchange rates for supported currencies only, never guessed', async () => {
    const r = await new Client().get('/api/v1/fx');
    expect(r.status).toBe(200);
    expect(r.data.base).toBe('USD');
    expect(r.data.rates).toMatchObject({ KES: 129.5, NGN: 1550, GBP: 0.79, EUR: 0.92 });
    // Unknown codes, the base itself and invalid rates are dropped.
    expect(r.data.rates.XYZ).toBeUndefined();
    expect(r.data.rates.USD).toBeUndefined();
    expect(r.data.rates.JPY).toBeUndefined();
    expect(r.data.updatedAt).toBeTruthy();
  });

  it('suggests a currency from the country and lets the user choose another', async () => {
    const { c, user } = await signup('INVESTOR', { country: 'Kenya' });
    expect(user.preferredCurrency).toBe('KES');
    const set = await c.patch('/api/v1/user/profile', { preferredCurrency: 'ngn' });
    expect(set.status).toBe(200);
    expect(set.data.user.preferredCurrency).toBe('NGN');
    expect((await c.get('/api/v1/auth/me')).data.user.preferredCurrency).toBe('NGN');
    expect((await c.patch('/api/v1/user/profile', { preferredCurrency: 'ABC' })).status).toBe(400);
  });

  it('only accepts raises in US dollars', async () => {
    const { c } = await signup('PROJECT_OWNER');
    const r = await c.post('/api/v1/projects', {
      title: 'Pound Bakery', category: 'Food & Beverage', location: 'Ghana', investmentStage: 'Seed', fundingType: 'Equity',
      currency: 'GBP', shortSummary: 'A test business.', fundingRequestAmount: 10000, minimumInvestmentAmount: 10, equityOffered: 10, status: 'DRAFT',
    });
    expect(r.status).toBe(400);
    expect(JSON.stringify(r.data)).toMatch(/US dollars/);
  });

  it('lets staff set rates by hand, and nobody else', async () => {
    const { c: investor } = await signup();
    expect((await investor.put('/api/v1/admin/fx', { rates: { KES: 130 } })).status).toBe(403);
    const { c: admin } = await staff('ADMIN');
    const r = await admin.put('/api/v1/admin/fx', { rates: { KES: 130.25 } });
    expect(r.status).toBe(200);
    expect(r.data.rates.KES).toBe(130.25);
    expect((await admin.put('/api/v1/admin/fx', { rates: { XYZ: 2 } })).status).toBe(400);
  });
});
