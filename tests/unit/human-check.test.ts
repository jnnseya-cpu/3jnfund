import { afterEach, describe, it, expect, vi } from 'vitest';
import { assertHuman, humanCheckConfig, humanCheckStatus } from '@3jn/backend/human-check';

const KEYS = ['TRUST_PROXY', 'TURNSTILE_SECRET_KEY', 'TURNSTILE_SITE_KEY', 'RECAPTCHA_SECRET_KEY', 'NEXT_PUBLIC_RECAPTCHA_SITE_KEY'];
const req = new Request('https://example.test/api/v1/auth/signup', { method: 'POST', headers: { 'x-forwarded-for': '203.0.113.9' } });

afterEach(() => {
  for (const k of KEYS) delete process.env[k];
  vi.unstubAllGlobals();
});

describe('the "I am human" check', () => {
  it('is off without keys, and says which key is missing when only one is set', async () => {
    expect(humanCheckConfig()).toBeNull();
    await expect(assertHuman(req, undefined)).resolves.toBeUndefined();
    process.env.TURNSTILE_SECRET_KEY = 'secret';
    expect(humanCheckConfig()).toBeNull();
    expect(humanCheckStatus().detail).toContain('TURNSTILE_SITE_KEY');
  });

  it('asks the provider with the secret key and refuses a missing or failed answer', async () => {
    // Behind a trusted proxy, which adds the visitor's address to x-forwarded-for.
    process.env.TRUST_PROXY = 'true';
    process.env.TURNSTILE_SECRET_KEY = 'secret';
    process.env.TURNSTILE_SITE_KEY = 'site';
    expect(humanCheckConfig()?.provider).toBe('turnstile');
    const fetchMock = vi.fn(async (_url: string, init: RequestInit) => {
      const body = init.body as URLSearchParams;
      return new Response(JSON.stringify({ success: body.get('response') === 'good' && body.get('secret') === 'secret' && body.get('remoteip') === '203.0.113.9' }));
    });
    vi.stubGlobal('fetch', fetchMock);
    await expect(assertHuman(req, undefined)).rejects.toMatchObject({ code: 'HUMAN_CHECK_REQUIRED' });
    await expect(assertHuman(req, 'bad')).rejects.toMatchObject({ code: 'HUMAN_CHECK_FAILED' });
    await expect(assertHuman(req, 'good')).resolves.toBeUndefined();
    expect(fetchMock.mock.calls[0][0]).toBe('https://challenges.cloudflare.com/turnstile/v0/siteverify');
  });

  it('uses reCAPTCHA (site key with the NEXT_PUBLIC_ prefix) and its v3 score', async () => {
    process.env.RECAPTCHA_SECRET_KEY = 'secret';
    process.env.NEXT_PUBLIC_RECAPTCHA_SITE_KEY = 'site';
    expect(humanCheckConfig()?.provider).toBe('recaptcha');
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ success: true, score: 0.2 }))));
    await expect(assertHuman(req, 'token')).rejects.toMatchObject({ code: 'HUMAN_CHECK_FAILED' });
  });

  it('asks the person to try again when the provider cannot be reached', async () => {
    process.env.TURNSTILE_SECRET_KEY = 'secret';
    process.env.TURNSTILE_SITE_KEY = 'site';
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('network'); }));
    await expect(assertHuman(req, 'token')).rejects.toMatchObject({ code: 'HUMAN_CHECK_UNAVAILABLE' });
  });
});
