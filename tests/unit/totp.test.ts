import { describe, it, expect } from 'vitest';
import { base32Decode, base32Encode, codeAt, hashRecovery, matchCode, newRecoveryCodes, readChallenge, seal, signChallenge, unseal, challengeStamp } from '@3jn/backend/security/totp';

// RFC 6238 appendix B test secret ("12345678901234567890").
const SECRET = base32Encode(Buffer.from('12345678901234567890'));

describe('two-step sign-in codes', () => {
  it('matches the RFC 6238 test values', () => {
    expect(SECRET).toBe('GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ');
    expect(base32Decode(SECRET).toString()).toBe('12345678901234567890');
    expect(codeAt(SECRET, Math.floor(59 / 30))).toBe('287082');
    expect(codeAt(SECRET, Math.floor(1111111109 / 30))).toBe('081804');
    expect(codeAt(SECRET, Math.floor(2000000000 / 30))).toBe('279037');
  });

  it('accepts one step of clock drift and never the same step twice', () => {
    const now = 1_700_000_000_000;
    const step = Math.floor(now / 30_000);
    expect(matchCode(SECRET, codeAt(SECRET, step), null, now)).toBe(step);
    expect(matchCode(SECRET, codeAt(SECRET, step - 1), null, now)).toBe(step - 1);
    expect(matchCode(SECRET, codeAt(SECRET, step - 2), null, now)).toBeNull();
    expect(matchCode(SECRET, codeAt(SECRET, step), step, now)).toBeNull();
    expect(matchCode(SECRET, 'abcdef', null, now)).toBeNull();
  });

  it('encrypts secrets, signs short-lived challenges and hashes recovery codes', () => {
    const sealed = seal(SECRET);
    expect(sealed).not.toContain(SECRET);
    expect(unseal(sealed)).toBe(SECRET);
    const tampered = sealed.slice(0, -2) + (sealed.endsWith('A') ? 'BB' : 'AA');
    expect(() => unseal(tampered)).toThrow();

    const now = Date.now();
    const u = { id: 'user-1', passwordHash: 'scrypt$a', totpEnabledAt: new Date(0) };
    const c = signChallenge(u, now);
    expect(readChallenge(c, now)?.userId).toBe('user-1');
    expect(readChallenge(c, now)?.stamp).toBe(challengeStamp(u));
    expect(readChallenge(c, now + 6 * 60_000)).toBeNull();
    expect(readChallenge(c.replace('user-1', 'user-2'), now)).toBeNull();
    // A new password (or two-step sign-in set up again) changes the stamp, so older challenges no longer match.
    expect(challengeStamp({ ...u, passwordHash: 'scrypt$b' })).not.toBe(readChallenge(c, now)?.stamp);

    const codes = newRecoveryCodes();
    expect(codes).toHaveLength(10);
    expect(new Set(codes).size).toBe(10);
    expect(hashRecovery(codes[0].toLowerCase().replace('-', ' '))).toBe(hashRecovery(codes[0]));
  });
});
