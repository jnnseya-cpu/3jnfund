import { describe, it, expect, beforeAll } from 'vitest';
import { createHash, generateKeyPairSync, sign } from 'node:crypto';
import { decryptToken, encryptToken, matchOwnership, plaidCountryCode, plaidEnabled, verifyPlaidWebhook } from '@3jn/backend/plaid';

beforeAll(() => {
  process.env.PLAID_SECRET = 'unit-test-secret';
});

describe('Plaid helpers', () => {
  it('is off unless both keys are set', () => {
    const id = process.env.PLAID_CLIENT_ID;
    delete process.env.PLAID_CLIENT_ID;
    expect(plaidEnabled()).toBe(false);
    process.env.PLAID_CLIENT_ID = 'x';
    expect(plaidEnabled()).toBe(true);
    if (id === undefined) delete process.env.PLAID_CLIENT_ID;
    else process.env.PLAID_CLIENT_ID = id;
  });

  it('knows where Plaid works', () => {
    expect(plaidCountryCode('United States')).toBe('US');
    expect(plaidCountryCode('United Kingdom')).toBe('GB');
    expect(plaidCountryCode('Kenya')).toBeNull();
    expect(plaidCountryCode(undefined)).toBeNull();
  });

  it('encrypts access tokens and detects tampering', () => {
    const enc = encryptToken('access-sandbox-123');
    expect(enc).not.toContain('access');
    expect(encryptToken('access-sandbox-123')).not.toBe(enc); // fresh IV each time
    expect(decryptToken(enc)).toBe('access-sandbox-123');
    const parts = enc.split(':');
    parts[3] = Buffer.from('tampered').toString('base64');
    expect(() => decryptToken(parts.join(':'))).toThrow();
  });

  it('matches account holder names sensibly', () => {
    expect(matchOwnership('Amani Mbuyi', ['AMANI J MBUYI'])).toBe('VERIFIED');
    expect(matchOwnership('José Núñez', ['Jose Nunez'])).toBe('VERIFIED');
    expect(matchOwnership('Amani Mbuyi', ['Mbuyi Amani'])).toBe('VERIFIED');
    expect(matchOwnership('Amani Mbuyi', ['Joint: Alice Smith', 'Amani Mbuyi'])).toBe('VERIFIED');
    expect(matchOwnership('Amani Mbuyi', ['Amani Kabila'])).toBe('MISMATCH');
    expect(matchOwnership('Amani Mbuyi', [])).toBe('UNAVAILABLE');
    expect(matchOwnership('Amani Mbuyi', null)).toBe('UNAVAILABLE');
  });

  it('accepts only webhooks signed for exactly this body, recently', async () => {
    const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
    const jwk = { ...publicKey.export({ format: 'jwk' }), kid: 'k1', expired_at: null };
    const b64 = (s: string | Buffer) => Buffer.from(s).toString('base64url');
    const jwt = (body: string, iat = Math.floor(Date.now() / 1000), kid = 'k1') => {
      const h = b64(JSON.stringify({ alg: 'ES256', kid }));
      const c = b64(JSON.stringify({ iat, request_body_sha256: createHash('sha256').update(body).digest('hex') }));
      return `${h}.${c}.${b64(sign('sha256', Buffer.from(`${h}.${c}`), { key: privateKey, dsaEncoding: 'ieee-p1363' }))}`;
    };
    const getKey = async () => jwk;
    const body = '{"webhook_type":"ITEM"}';
    expect(await verifyPlaidWebhook(jwt(body), body, getKey)).toBe(true);
    expect(await verifyPlaidWebhook(jwt(body), body + ' ', getKey)).toBe(false);
    expect(await verifyPlaidWebhook(jwt(body, Math.floor(Date.now() / 1000) - 600), body, getKey)).toBe(false);
    expect(await verifyPlaidWebhook(null, body, getKey)).toBe(false);
    const other = generateKeyPairSync('ec', { namedCurve: 'P-256' });
    const forged = jwt(body).split('.');
    forged[2] = b64(sign('sha256', Buffer.from(`${forged[0]}.${forged[1]}`), { key: other.privateKey, dsaEncoding: 'ieee-p1363' }));
    expect(await verifyPlaidWebhook(forged.join('.'), body, getKey)).toBe(false);
  });
});
