import 'server-only';
import { createHmac, timingSafeEqual } from 'node:crypto';

/**
 * Mobile-money checkout through BitriPay and KODA. Each is on only when its
 * secret key is set. Amounts are USD minor units (cents), like everything else.
 *
 * BitriPay (https://api.bitripay.com/v1, OpenAPI 2026-09-01): a payment gateway.
 *   BITRIPAY_SECRET_KEY, BITRIPAY_WEBHOOK_SECRET (whsec_ from POST /webhook_endpoints)
 *   Webhook header: BitriPay-Signature: t=<unix>,v1=<hex hmac-sha256(secret, `${t}.${rawBody}`)>
 *   Refunds through POST /refunds.
 * KODA (https://kodajnn.com/v1): payment verification. The payer sends money to
 * your own mobile-money number; KODA verifies it. KODA never holds or moves
 * money, so refunds of KODA payments are made by a person.
 *   KODA_SECRET_KEY, KODA_WEBHOOK_SECRET
 *   Webhook header: x-koda-signature = hex hmac-sha256(secret, rawBody)
 *
 * The webhook only tells us which payment changed. Its status is always
 * re-read from the provider's API before anything is confirmed.
 */
export type MobileProvider = 'bitripay' | 'koda';
export const MOBILE_PROVIDERS: MobileProvider[] = ['bitripay', 'koda'];

const CONFIG = {
  bitripay: { key: () => process.env.BITRIPAY_SECRET_KEY, secret: () => process.env.BITRIPAY_WEBHOOK_SECRET, base: () => process.env.BITRIPAY_BASE_URL || 'https://api.bitripay.com/v1' },
  koda: { key: () => process.env.KODA_SECRET_KEY, secret: () => process.env.KODA_WEBHOOK_SECRET, base: () => process.env.KODA_BASE_URL || 'https://kodajnn.com/v1' },
} as const;

export const providerEnabled = (p: MobileProvider) => Boolean(CONFIG[p].key());
export const isMobileProvider = (s: string | undefined | null): s is MobileProvider => s === 'bitripay' || s === 'koda';

export class ProviderError extends Error {
  constructor(public provider: MobileProvider, message: string, public status = 502) {
    super(message);
  }
}

type Json = Record<string, unknown>;
const str = (v: unknown) => (typeof v === 'string' && v ? v : undefined);
const obj = (v: unknown) => (v && typeof v === 'object' ? (v as Json) : undefined);

async function call(p: MobileProvider, method: 'GET' | 'POST', path: string, body?: Json, idempotencyKey?: string): Promise<Json> {
  const res = await fetch(`${CONFIG[p].base()}${path}`, {
    method,
    headers: {
      authorization: `Bearer ${CONFIG[p].key()}`,
      accept: 'application/json',
      ...(body ? { 'content-type': 'application/json' } : {}),
      ...(idempotencyKey ? { 'idempotency-key': idempotencyKey } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(20_000),
  });
  const data = (await res.json().catch(() => ({}))) as Json;
  if (!res.ok) {
    const err = obj(data.error) ?? data;
    console.error(`[${p}] ${method} ${path} failed (${res.status}): ${str(err.code) ?? ''} ${str(err.message) ?? ''}`);
    throw new ProviderError(p, `Mobile money is unavailable right now (${p === 'bitripay' ? 'BitriPay' : 'KODA'}). Please try again or pay by card.`);
  }
  return data;
}

export type CreatedIntent = { intentId: string; checkoutUrl: string };

/** Creates a payment and returns where to send the payer. */
export async function createIntent(
  p: MobileProvider,
  o: { rowId: string; amountMinor: number; currency: string; description: string; metadata: Record<string, string>; successUrl: string; cancelUrl: string }
): Promise<CreatedIntent> {
  let r: Json;
  if (p === 'bitripay') {
    r = await call(p, 'POST', '/payment_intents', {
      amount_minor: o.amountMinor,
      currency: o.currency,
      description: o.description.slice(0, 200),
      reference: o.rowId,
      purpose_code: 'GENERAL_MERCHANT',
      expires_in_minutes: 60,
      metadata: { ...o.metadata, row_id: o.rowId },
      success_url: o.successUrl,
      cancel_url: o.cancelUrl,
    }, `3jn-${o.rowId}`);
  } else {
    r = await call(p, 'POST', '/intents', {
      amount: o.amountMinor,
      currency: o.currency,
      metadata: { ...o.metadata, row_id: o.rowId, order_id: o.rowId },
      success_url: o.successUrl,
    });
  }
  const data = obj(r.data) ?? r;
  const intentId = str(data.intent_id) ?? str(data.id) ?? str(obj(data.payment_intent)?.id);
  const checkoutUrl = str(data.checkout_url) ?? str(obj(data.next_action)?.checkout_url);
  if (!intentId || !checkoutUrl) throw new ProviderError(p, 'The payment could not be started. Please try again.');
  return { intentId, checkoutUrl };
}

export type NormalisedStatus = 'succeeded' | 'failed' | 'pending';

/** Maps a provider status to ours. Anything unknown, including "ambiguous", stays pending. */
export function normaliseStatus(raw: string | undefined): NormalisedStatus {
  const s = (raw ?? '').toLowerCase();
  if (['succeeded', 'settled', 'captured', 'verified', 'paid', 'completed', 'confirmed'].includes(s)) return 'succeeded';
  if (['failed', 'cancelled', 'canceled', 'expired', 'rejected', 'declined'].includes(s)) return 'failed';
  return 'pending';
}

/** The provider's own record of the payment: the only source of truth. */
export async function fetchStatus(p: MobileProvider, intentId: string): Promise<{ status: NormalisedStatus; raw: string; paidMinor: number | null; currency: string | null }> {
  const r = await call(p, 'GET', p === 'bitripay' ? `/payment_intents/${encodeURIComponent(intentId)}` : `/intents/${encodeURIComponent(intentId)}`);
  const data = obj(r.data) ?? r;
  const raw = str(data.status) ?? str(data.state) ?? '';
  // What was actually paid, when the provider says (so an underpayment is never taken as the full amount).
  const paid = Number(data.amount_received_minor ?? data.amount_minor ?? NaN);
  const currency = str(data.currency)?.toUpperCase() ?? null;
  return { status: normaliseStatus(raw), raw, paidMinor: Number.isFinite(paid) ? paid : null, currency };
}

/** BitriPay refunds the payer automatically; KODA payments need a person to refund them. */
export async function refund(p: MobileProvider, intentId: string, rowId: string, reason: string, amountMinor?: number): Promise<{ automatic: boolean; reference?: string }> {
  if (p === 'koda') return { automatic: false };
  // amount_minor: a partial refund (the provider's fee is not refunded); the whole payment when not given.
  const r = await call(p, 'POST', '/refunds', { payment_intent: intentId, reason: reason.slice(0, 200), ...(amountMinor ? { amount_minor: amountMinor } : {}) }, `3jn-refund-${rowId}`);
  const data = obj(r.data) ?? r;
  return { automatic: true, reference: str(data.id) };
}

/* ------------------------------------------------------------------ */
/* Webhook signatures                                                  */
/* ------------------------------------------------------------------ */

const safeEqualHex = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

/** BitriPay-Signature: t=<unix>,v1=<hex>; the timestamp must be within 5 minutes. */
export function verifyBitripaySignature(header: string | null, rawBody: string, secret = CONFIG.bitripay.secret(), now = Date.now()): boolean {
  if (!header || !secret) return false;
  const parts = Object.fromEntries(header.split(',').map((kv) => kv.trim().split('=') as [string, string]));
  const t = Number(parts.t);
  const v1 = parts.v1;
  if (!t || !v1 || Math.abs(now / 1000 - t) > 5 * 60) return false;
  const expected = createHmac('sha256', secret).update(`${t}.${rawBody}`).digest('hex');
  return safeEqualHex(v1.toLowerCase(), expected);
}

/** x-koda-signature: hex HMAC-SHA256 of the raw body (a "sha256=" prefix is accepted). */
export function verifyKodaSignature(header: string | null, rawBody: string, secret = CONFIG.koda.secret()): boolean {
  if (!header || !secret) return false;
  const got = header.trim().replace(/^sha256=/i, '').toLowerCase();
  const expected = createHmac('sha256', secret).update(rawBody).digest('hex');
  return safeEqualHex(got, expected);
}

/** Finds the payment id in a webhook body, whatever its exact shape. */
export function intentIdFromEvent(p: MobileProvider, body: Json): string | undefined {
  const data = obj(body.data);
  const object = obj(data?.object) ?? obj(body.object) ?? obj(body.payment_intent) ?? obj(body.intent);
  return (
    str(body.intent_id) ??
    str(data?.intent_id) ??
    str(object?.id) ??
    str(data?.payment_intent) ??
    str(body.payment_intent) ??
    str(data?.id) ??
    (p === 'koda' ? str(body.id) : undefined)
  );
}
