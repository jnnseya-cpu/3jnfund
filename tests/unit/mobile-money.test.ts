import { describe, it, expect } from 'vitest';
import { createHmac } from 'node:crypto';
import { intentIdFromEvent, normaliseStatus, verifyBitripaySignature, verifyKodaSignature } from '@3jn/backend/mobile-money';

describe('mobile money helpers', () => {
  it('checks BitriPay signatures: t=<unix>,v1=<hmac of t.body>, recent only', () => {
    const body = '{"type":"payment_intent.succeeded"}';
    const now = Date.now();
    const t = Math.floor(now / 1000);
    const v1 = createHmac('sha256', 'whsec_x').update(`${t}.${body}`).digest('hex');
    expect(verifyBitripaySignature(`t=${t},v1=${v1}`, body, 'whsec_x', now)).toBe(true);
    expect(verifyBitripaySignature(`t=${t}, v1=${v1}`, body, 'whsec_x', now)).toBe(true);
    expect(verifyBitripaySignature(`t=${t},v1=${v1}`, body + ' ', 'whsec_x', now)).toBe(false);
    expect(verifyBitripaySignature(`t=${t},v1=${v1}`, body, 'other', now)).toBe(false);
    expect(verifyBitripaySignature(`t=${t},v1=${v1}`, body, 'whsec_x', now + 10 * 60_000)).toBe(false);
    expect(verifyBitripaySignature(null, body, 'whsec_x', now)).toBe(false);
    expect(verifyBitripaySignature(`t=${t},v1=${v1}`, body, undefined, now)).toBe(false);
  });

  it('checks KODA signatures: hex HMAC of the raw body', () => {
    const body = '{"event":"payment.verified"}';
    const sig = createHmac('sha256', 'k').update(body).digest('hex');
    expect(verifyKodaSignature(sig, body, 'k')).toBe(true);
    expect(verifyKodaSignature(`sha256=${sig}`, body, 'k')).toBe(true);
    expect(verifyKodaSignature(sig, body, 'other')).toBe(false);
    expect(verifyKodaSignature(sig.slice(2), body, 'k')).toBe(false);
  });

  it('maps provider statuses, keeping anything unclear pending', () => {
    expect(['SUCCEEDED', 'settled', 'verified', 'CAPTURED'].map(normaliseStatus)).toEqual(['succeeded', 'succeeded', 'succeeded', 'succeeded']);
    expect(['FAILED', 'expired', 'CANCELLED', 'declined'].map(normaliseStatus)).toEqual(['failed', 'failed', 'failed', 'failed']);
    expect(['AMBIGUOUS', 'PROCESSING', 'awaiting', '', undefined].map(normaliseStatus)).toEqual(['pending', 'pending', 'pending', 'pending', 'pending']);
  });

  it('finds the payment id whatever the event shape', () => {
    expect(intentIdFromEvent('bitripay', { type: 'payment_intent.succeeded', data: { object: { id: 'pi_1' } } })).toBe('pi_1');
    expect(intentIdFromEvent('bitripay', { data: { payment_intent: 'pi_2' } })).toBe('pi_2');
    expect(intentIdFromEvent('koda', { event: 'payment.verified', intent_id: 'int_3' })).toBe('int_3');
    expect(intentIdFromEvent('koda', { event: 'payment.verified', data: { intent_id: 'int_4' } })).toBe('int_4');
    expect(intentIdFromEvent('bitripay', { type: 'x' })).toBeUndefined();
  });
});
