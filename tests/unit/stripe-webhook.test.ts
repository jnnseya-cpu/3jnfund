import { describe, it, expect, beforeAll } from 'vitest';
import Stripe from 'stripe';
import { POST } from '@3jn/backend/routes/v1/stripe/webhook/route';

/** The webhook accepts events signed by either Stripe destination. */
const stripe = new Stripe('sk_test_unit');
const event = (type: string) => JSON.stringify({ id: 'evt_1', object: 'event', type, data: { object: { id: 'acct_1', object: 'account', charges_enabled: false, payouts_enabled: false } } });
const send = (payload: string, secret: string) =>
  POST(new Request('http://x/api/v1/stripe/webhook', { method: 'POST', body: payload, headers: { 'stripe-signature': stripe.webhooks.generateTestHeaderString({ payload, secret }) } }));

beforeAll(() => {
  Object.assign(process.env, { STRIPE_SECRET_KEY: 'sk_test_unit', STRIPE_WEBHOOK_SECRET: 'whsec_account', STRIPE_CONNECT_WEBHOOK_SECRET: 'whsec_connect' });
});

describe('Stripe webhook signatures', () => {
  it('accepts the "Your account" and the "Connected accounts" destinations, nothing else', async () => {
    // An event type with nothing to do, so no database is needed.
    expect((await send(event('customer.created'), 'whsec_account')).status).toBe(200);
    expect((await send(event('customer.created'), 'whsec_connect')).status).toBe(200);
    expect((await send(event('customer.created'), 'whsec_other')).status).toBe(400);
  });
});
