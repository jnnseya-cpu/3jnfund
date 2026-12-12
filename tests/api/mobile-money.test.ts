import { spawn, type ChildProcess } from 'node:child_process';
import { createHmac } from 'node:crypto';
import { createServer, type Server } from 'node:http';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { Client, sql, staff, TEST_DB, uniqueEmail } from './helpers';

/**
 * BitriPay and KODA mobile money, end to end. These tests run their own
 * backend with both providers switched on, against fake provider servers that
 * follow the providers' documented API (intents, status, refunds, signatures).
 */
const PORT = 3102;
const BASE = `http://localhost:${PORT}`;
const FAKE_BITRIPAY = 3196;
const FAKE_KODA = 3197;
const BITRIPAY_SECRET = 'whsec_test_bitripay';
const KODA_SECRET = 'koda_webhook_test';
const CRON = 'mm-cron-secret';

type Intent = { id: string; status: string; amount: number; metadata: Record<string, string>; idem?: string };
const bitripay = { intents: new Map<string, Intent>(), refunds: [] as { payment_intent: string; amount_minor?: number }[], keys: new Set<string>() };
const koda = { intents: new Map<string, Intent>() };
let n = 0;
let servers: Server[] = [];
let backend: ChildProcess | undefined;

function fakeBitripay() {
  return createServer((req, res) => {
    let raw = '';
    req.on('data', (d) => (raw += d));
    req.on('end', () => {
      const send = (s: number, b: unknown) => {
        res.writeHead(s, { 'content-type': 'application/json' });
        res.end(JSON.stringify(b));
      };
      if (req.headers.authorization !== 'Bearer sk_test_3jn') return send(401, { error: { code: 'invalid_key', message: 'bad key' } });
      const body = raw ? JSON.parse(raw) : {};
      if (req.method === 'POST' && req.url === '/payment_intents') {
        const idem = String(req.headers['idempotency-key'] ?? '');
        if (!idem) return send(400, { error: { code: 'idempotency_key_required' } });
        const existing = [...bitripay.intents.values()].find((i) => i.idem === idem);
        const it = existing ?? { id: `pi_test_${++n}`, status: 'REQUIRES_PAYMENT_METHOD', amount: body.amount_minor, metadata: body.metadata, idem };
        bitripay.intents.set(it.id, it);
        return send(201, { id: it.id, status: it.status, amount_minor: it.amount, currency: body.currency, checkout_url: `https://pay.bitripay.test/c/${it.id}`, client_secret: `${it.id}_secret`, qr_payload: '000201' });
      }
      const get = /^\/payment_intents\/([\w-]+)$/.exec(req.url ?? '');
      if (req.method === 'GET' && get) {
        const it = bitripay.intents.get(get[1]);
        return it ? send(200, { id: it.id, status: it.status, amount_minor: it.amount, metadata: it.metadata }) : send(404, { error: { code: 'not_found' } });
      }
      if (req.method === 'POST' && req.url === '/refunds') {
        bitripay.refunds.push(body);
        return send(201, { id: `re_test_${++n}`, status: 'SUCCEEDED', payment_intent: body.payment_intent });
      }
      send(404, { error: { code: 'not_found' } });
    });
  }).listen(FAKE_BITRIPAY, '127.0.0.1');
}

function fakeKoda() {
  return createServer((req, res) => {
    let raw = '';
    req.on('data', (d) => (raw += d));
    req.on('end', () => {
      const send = (s: number, b: unknown) => {
        res.writeHead(s, { 'content-type': 'application/json' });
        res.end(JSON.stringify(b));
      };
      if (req.headers.authorization !== 'Bearer koda_test_3jn') return send(401, { error: { code: 'missing_key' } });
      const body = raw ? JSON.parse(raw) : {};
      if (req.method === 'POST' && req.url === '/intents') {
        const it = { id: `int_test_${++n}`, status: 'awaiting', amount: body.amount, metadata: body.metadata };
        koda.intents.set(it.id, it);
        return send(201, { intent_id: it.id, client_secret: `cs_${it.id}`, checkout_url: `https://kodajnn.test/pay/${it.id}?cs=cs_${it.id}` });
      }
      const get = /^\/intents\/([\w-]+)$/.exec(req.url ?? '');
      if (req.method === 'GET' && get) {
        const it = koda.intents.get(get[1]);
        return it ? send(200, { intent_id: it.id, status: it.status, amount: it.amount }) : send(404, { error: { code: 'not_found' } });
      }
      send(404, { error: { code: 'not_found' } });
    });
  }).listen(FAKE_KODA, '127.0.0.1');
}

const bitripayWebhook = async (body: object, opts: { badSig?: boolean; t?: number } = {}) => {
  const raw = JSON.stringify(body);
  const t = opts.t ?? Math.floor(Date.now() / 1000);
  const v1 = createHmac('sha256', opts.badSig ? 'wrong' : BITRIPAY_SECRET).update(`${t}.${raw}`).digest('hex');
  return (await fetch(`${BASE}/api/v1/payments/bitripay/webhook`, { method: 'POST', headers: { 'content-type': 'application/json', 'bitripay-signature': `t=${t},v1=${v1}` }, body: raw })).status;
};
const kodaWebhook = async (body: object, secret = KODA_SECRET) => {
  const raw = JSON.stringify(body);
  return (await fetch(`${BASE}/api/v1/payments/koda/webhook`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-koda-signature': createHmac('sha256', secret).update(raw).digest('hex') }, body: raw })).status;
};
const cron = () => fetch(`${BASE}/api/v1/agents/cron`, { headers: { authorization: `Bearer ${CRON}` } }).then((r) => r.json());

async function investor() {
  const c = new Client(BASE);
  const r = await c.post('/api/v1/auth/signup', { email: uniqueEmail('mm'), password: 'Secret-pass-1', name: 'Mobile Investor', role: 'INVESTOR', country: 'Congo, Democratic Republic of the' });
  await sql(`update users set kyc_status = 'APPROVED', email_verified_at = now() where id = $1`, [r.data.user.id]);
  return { c, user: r.data.user };
}

async function liveProject(opts: { target?: number; minimum?: number } = {}) {
  const [owner] = await sql(`insert into users (email, password_hash, name, role, kyc_status) values ($1, 'x', 'MM Founder', 'PROJECT_OWNER', 'APPROVED') returning id`, [uniqueEmail('mmf')]);
  const slug = `mm-${Date.now()}-${n++}`;
  const [p] = await sql(
    `insert into projects (owner_id, slug, title, status, type, currency, funding_target, minimum_funding_threshold, minimum_investment_amount, equity_offered, end_date)
     values ($1, $2, 'Kinshasa Solar Kiosks', 'LIVE', 'Equity', 'USD', $3, $4, 10, 20, now() + interval '30 days') returning id`,
    [owner.id, slug, opts.target ?? 100000, opts.minimum ?? 0]
  );
  return p.id as string;
}

beforeAll(async () => {
  servers = [fakeBitripay(), fakeKoda()];
  const { PAYMENTS_SIMULATE: _s, ...env } = process.env;
  void _s;
  backend = spawn(process.execPath, ['packages/backend/dist/server.mjs'], {
    env: {
      ...env,
      PORT: String(PORT),
      HOST: '127.0.0.1',
      DATABASE_URL: TEST_DB,
      NODE_ENV: 'production',
      TRUST_PROXY: 'true',
      CRON_SECRET: CRON,
      STRIPE_SECRET_KEY: '',
      ANTHROPIC_API_KEY: '',
      OPENAI_API_KEY: '',
      GEMINI_API_KEY: '',
      AI_FAKE_PROVIDER_FILE: new URL('./ai-fixtures.json', import.meta.url).pathname,
      EMAIL_OUTBOX_FILE: '/dev/null',
      BITRIPAY_SECRET_KEY: 'sk_test_3jn',
      BITRIPAY_WEBHOOK_SECRET: BITRIPAY_SECRET,
      BITRIPAY_BASE_URL: `http://127.0.0.1:${FAKE_BITRIPAY}`,
      KODA_SECRET_KEY: 'koda_test_3jn',
      KODA_WEBHOOK_SECRET: KODA_SECRET,
      KODA_BASE_URL: `http://127.0.0.1:${FAKE_KODA}`,
    },
    stdio: 'ignore',
    detached: true,
  });
  const end = Date.now() + 30_000;
  for (;;) {
    try {
      if ((await fetch(`${BASE}/healthz`)).ok) break;
    } catch {
      // starting
    }
    if (Date.now() > end) throw new Error('mobile-money backend did not start');
    await new Promise((r) => setTimeout(r, 300));
  }
}, 60_000);

afterAll(() => {
  if (backend?.pid) process.kill(-backend.pid, 'SIGTERM');
  for (const s of servers) s.close();
});

describe('mobile money with BitriPay and KODA (on only when their keys are set)', () => {
  it('offers exactly the methods that are set up', async () => {
    const r = await new Client(BASE).get('/api/v1/payments/methods');
    expect(r.data.methods.map((m: { id: string }) => m.id)).toEqual(['bitripay', 'koda']);
    const { c } = await investor();
    const projectId = await liveProject();
    const card = await c.post('/api/v1/investments', { projectId, amount: 100, acceptRisk: true, method: 'card' });
    expect(card.status).toBe(400);
    expect(card.data.code).toBe('METHOD_UNAVAILABLE');
  });

  it('BitriPay: checkout, then only a signed webhook backed by the real status confirms the investment, once', async () => {
    const { c } = await investor();
    const projectId = await liveProject();
    const r = await c.post('/api/v1/investments', { projectId, amount: 500, acceptRisk: true, method: 'bitripay' });
    expect(r.status).toBe(201);
    expect(r.data.checkoutUrl).toMatch(/^https:\/\/pay\.bitripay\.test\/c\/pi_test_/);
    const intentId = r.data.checkoutUrl.split('/').pop();
    expect(bitripay.intents.get(intentId)!.amount).toBe(52850); // $500 + 2% + the BitriPay fee (3.5%, grossed up)

    // Unsigned, wrongly signed and stale notices are refused.
    expect(await bitripayWebhook({ type: 'payment_intent.succeeded', data: { object: { id: intentId } } }, { badSig: true })).toBe(400);
    expect(await bitripayWebhook({ type: 'payment_intent.succeeded', data: { object: { id: intentId } } }, { t: Math.floor(Date.now() / 1000) - 3600 })).toBe(400);
    // A correctly signed notice is not enough while BitriPay still says the payment is pending.
    expect(await bitripayWebhook({ type: 'payment_intent.succeeded', data: { object: { id: intentId } } })).toBe(200);
    let [inv] = await sql('select status from investments where id = $1', [r.data.investmentId]);
    expect(inv.status).toBe('PAYMENT_PENDING');

    bitripay.intents.get(intentId)!.status = 'SUCCEEDED';
    expect(await bitripayWebhook({ type: 'payment_intent.succeeded', data: { object: { id: intentId } } })).toBe(200);
    expect(await bitripayWebhook({ type: 'payment_intent.settled', data: { object: { id: intentId } } })).toBe(200); // repeat
    [inv] = await sql('select status, payment_reference from investments where id = $1', [r.data.investmentId]);
    expect(inv).toMatchObject({ status: 'PAID', payment_reference: `bitripay:${intentId}` });
    const [p] = await sql('select raised_amount, investor_count from projects where id = $1', [projectId]);
    expect(p).toMatchObject({ raised_amount: '500', investor_count: 1 });
  });

  it('does not accept a payment for less than the amount due', async () => {
    const { c } = await investor();
    const projectId = await liveProject();
    const r = await c.post('/api/v1/investments', { projectId, amount: 400, acceptRisk: true, method: 'bitripay' });
    const intentId = r.data.checkoutUrl.split('/').pop();
    const it = bitripay.intents.get(intentId)!;
    it.amount = 100; // the payer was charged far less than asked
    it.status = 'SUCCEEDED';
    expect(await bitripayWebhook({ type: 'payment_intent.succeeded', data: { object: { id: intentId } } })).toBe(200);
    const [inv] = await sql('select status from investments where id = $1', [r.data.investmentId]);
    expect(inv.status).not.toBe('PAID');
    const [p] = await sql('select raised_amount from projects where id = $1', [projectId]);
    expect(p.raised_amount).toBe('0');
  });

  it('refunds a payment that arrives after its raise went back to the founder as a draft', async () => {
    const { c } = await investor();
    const projectId = await liveProject();
    const r = await c.post('/api/v1/investments', { projectId, amount: 300, acceptRisk: true, method: 'bitripay' });
    const intentId = r.data.checkoutUrl.split('/').pop();
    // The raise was withdrawn and an admin restored it as a draft before the payment completed.
    await sql(`update projects set status = 'DRAFT' where id = $1`, [projectId]);
    await sql(`update investments set status = 'CANCELLED' where id = $1`, [r.data.investmentId]);
    bitripay.intents.get(intentId)!.status = 'SUCCEEDED';
    expect(await bitripayWebhook({ type: 'payment_intent.succeeded', data: { object: { id: intentId } } })).toBe(200);
    const [inv] = await sql('select status from investments where id = $1', [r.data.investmentId]);
    expect(inv.status).toBe('REFUNDED');
    const [p] = await sql('select raised_amount, investor_count from projects where id = $1', [projectId]);
    expect(p).toMatchObject({ raised_amount: '0', investor_count: 0 });
  });

  it('KODA: the payer returns from checkout and the payment is checked with KODA', async () => {
    const { c } = await investor();
    const projectId = await liveProject();
    const r = await c.post('/api/v1/investments', { projectId, amount: 200, acceptRisk: true, method: 'koda' });
    const intentId = /pay\/(int_test_\d+)/.exec(r.data.checkoutUrl)![1];
    const [row] = await sql('select id from provider_payments where intent_id = $1', [intentId]);

    expect((await c.post(`/api/v1/payments/provider/${row.id}/sync`, {})).data.status).toBe('PENDING');
    const stranger = (await investor()).c;
    expect((await stranger.post(`/api/v1/payments/provider/${row.id}/sync`, {})).status).toBe(404);

    expect(await kodaWebhook({ event: 'payment.verified', intent_id: intentId }, 'wrong-secret')).toBe(400);
    koda.intents.get(intentId)!.status = 'verified';
    expect((await c.post(`/api/v1/payments/provider/${row.id}/sync`, {})).data.status).toBe('SUCCEEDED');
    expect(await kodaWebhook({ event: 'payment.verified', intent_id: intentId })).toBe(200); // late webhook: harmless
    const [inv] = await sql('select status from investments where id = $1', [r.data.investmentId]);
    expect(inv.status).toBe('PAID');
  });

  it('confirms payments whose webhook never arrived, and releases failed ones', async () => {
    const { c } = await investor();
    const projectId = await liveProject();
    const ok = await c.post('/api/v1/investments', { projectId, amount: 100, acceptRisk: true, method: 'bitripay' });
    const bad = await c.post('/api/v1/investments', { projectId, amount: 100, acceptRisk: true, method: 'koda' });
    bitripay.intents.get(ok.data.checkoutUrl.split('/').pop())!.status = 'SETTLED';
    koda.intents.get(/pay\/(int_test_\d+)/.exec(bad.data.checkoutUrl)![1])!.status = 'expired';
    await sql(`update provider_payments set created_at = now() - interval '5 minutes' where ref_id in ($1, $2)`, [ok.data.investmentId, bad.data.investmentId]);
    const summary = await cron();
    expect(summary.mobileMoney.confirmed).toBeGreaterThanOrEqual(1);
    const rows = await sql('select id, status from investments where id in ($1, $2)', [ok.data.investmentId, bad.data.investmentId]);
    expect(Object.fromEntries(rows.map((x: { id: string; status: string }) => [x.id, x.status]))).toEqual({ [ok.data.investmentId]: 'PAID', [bad.data.investmentId]: 'CANCELLED' });
  });

  it('refunds a failed raise: BitriPay automatically, KODA by a person who is alerted', async () => {
    const projectId = await liveProject({ target: 100000, minimum: 50000 });
    const a = await investor();
    const b = await investor();
    const viaBitripay = await a.c.post('/api/v1/investments', { projectId, amount: 300, acceptRisk: true, method: 'bitripay' });
    const viaKoda = await b.c.post('/api/v1/investments', { projectId, amount: 400, acceptRisk: true, method: 'koda' });
    const biId = viaBitripay.data.checkoutUrl.split('/').pop();
    const koId = /pay\/(int_test_\d+)/.exec(viaKoda.data.checkoutUrl)![1];
    bitripay.intents.get(biId)!.status = 'SUCCEEDED';
    koda.intents.get(koId)!.status = 'verified';
    await bitripayWebhook({ type: 'payment_intent.succeeded', data: { object: { id: biId } } });
    await kodaWebhook({ event: 'payment.verified', intent_id: koId });

    const { c: admin } = await staff('SUPER_ADMIN'); // staff on the shared test DB receive the alert
    await sql(`update projects set end_date = now() - interval '1 hour' where id = $1`, [projectId]);
    await cron();

    // The investment and the 2% are refunded ($306); the BitriPay fee the investor paid on top is not.
    const refund = bitripay.refunds.find((r) => r.payment_intent === biId);
    expect(refund?.amount_minor).toBe(30600);
    expect(bitripay.intents.get(biId)!.amount).toBeGreaterThan(30600);
    const [ia] = await sql('select status from investments where id = $1', [viaBitripay.data.investmentId]);
    const [ib] = await sql('select status from investments where id = $1', [viaKoda.data.investmentId]);
    expect(ia.status).toBe('REFUNDED');
    expect(ib.status).toBe('HELD'); // money still to be returned by hand
    const [alert] = await sql(`select count(*)::int as n from comm_deliveries where event_key = 'payments.manual_refund_needed'`);
    expect(alert.n).toBeGreaterThan(0);

    // Staff (on the main test server, same database) mark the KODA refund done.
    const list = (await admin.get('/api/v1/admin/payments/manual-refunds')).data.refunds;
    const mine = list.find((r: { intentId: string }) => r.intentId === koId);
    expect(mine.amountMinor).toBe(42280); // $400 + 2% + the mobile-money fee on KODA payments (3.5%, grossed up)
    expect((await admin.post(`/api/v1/admin/payments/${mine.id}/refunded`, { reference: 'MP240101.1234.A00001' })).status).toBe(200);
    const [after] = await sql('select status from investments where id = $1', [viaKoda.data.investmentId]);
    expect(after.status).toBe('REFUNDED');
    const [note] = await sql(`select description from notifications where user_id = $1 and title = 'Investment refunded'`, [b.user.id]);
    expect(note.description).toContain('MP240101.1234.A00001');
  });
});
