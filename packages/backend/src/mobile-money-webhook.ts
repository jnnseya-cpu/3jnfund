import 'server-only';
import { and, eq } from 'drizzle-orm';
import { getDb, schema } from './db';
import { syncProviderPayment } from './payments';
import { intentIdFromEvent, providerEnabled, verifyBitripaySignature, verifyKodaSignature, type MobileProvider } from './mobile-money';

/**
 * Shared webhook handling for BitriPay and KODA. Only signed requests are
 * accepted; the payment's status is then re-read from the provider before
 * anything is confirmed. Deliveries can repeat: applying one twice is harmless.
 */
export async function handleMobileMoneyWebhook(provider: MobileProvider, req: Request): Promise<Response> {
  if (!providerEnabled(provider)) return new Response('Not configured', { status: 503 });
  const raw = await req.text();
  const signed =
    provider === 'bitripay'
      ? verifyBitripaySignature(req.headers.get('bitripay-signature'), raw)
      : verifyKodaSignature(req.headers.get('x-koda-signature'), raw);
  if (!signed) return new Response('Invalid signature', { status: 400 });
  let body: Record<string, unknown>;
  try {
    body = JSON.parse(raw);
  } catch {
    return new Response('Invalid body', { status: 400 });
  }
  const intentId = intentIdFromEvent(provider, body);
  if (!intentId) return Response.json({ ok: true, ignored: 'no payment id' });
  const [row] = await getDb()
    .select()
    .from(schema.providerPayments)
    .where(and(eq(schema.providerPayments.provider, provider), eq(schema.providerPayments.intentId, intentId)));
  if (!row) return Response.json({ ok: true, ignored: 'unknown payment' });
  try {
    return Response.json({ ok: true, status: await syncProviderPayment(row) });
  } catch (e) {
    console.error(`[${provider} webhook] could not apply`, intentId, e);
    return new Response('Try again', { status: 500 }); // The provider retries.
  }
}
