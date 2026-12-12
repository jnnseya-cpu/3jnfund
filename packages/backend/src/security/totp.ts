import 'server-only';
import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { and, eq, isNull, lt, or, sql } from 'drizzle-orm';
import { getDb, schema } from '../db';

/**
 * Two-step sign-in with an authenticator app (RFC 6238: SHA-1, 6 digits, 30-second steps), as used by
 * Google Authenticator, Microsoft Authenticator, 1Password, Authy and others.
 */

const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export function base32Encode(buf: Buffer) {
  let bits = 0;
  let value = 0;
  let out = '';
  for (const byte of buf) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += B32[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += B32[(value << (5 - bits)) & 31];
  return out;
}

export function base32Decode(s: string) {
  const clean = s.replace(/[\s=-]/g, '').toUpperCase();
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (const ch of clean) {
    const i = B32.indexOf(ch);
    if (i < 0) throw new Error('Invalid base32');
    value = (value << 5) | i;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

export const STEP_SECONDS = 30;
export const currentStep = (now = Date.now()) => Math.floor(now / 1000 / STEP_SECONDS);

export function codeAt(secret: string, step: number) {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const h = createHmac('sha1', base32Decode(secret)).update(counter).digest();
  const o = h[h.length - 1] & 15;
  const n = ((h[o] & 127) << 24) | (h[o + 1] << 16) | (h[o + 2] << 8) | h[o + 3];
  return String(n % 1_000_000).padStart(6, '0');
}

/** The step a code matches (allowing one step of clock drift either way), or null. Steps up to `lastStep` are refused. */
export function matchCode(secret: string, code: string, lastStep: number | null, now = Date.now()) {
  const c = code.replace(/\s/g, '');
  if (!/^\d{6}$/.test(c)) return null;
  const cur = currentStep(now);
  for (const step of [cur - 1, cur, cur + 1]) {
    if (lastStep !== null && step <= lastStep) continue;
    if (timingSafeEqual(Buffer.from(codeAt(secret, step)), Buffer.from(c))) return step;
  }
  return null;
}

export const newSecret = () => base32Encode(randomBytes(20));

export function otpauthUrl(secret: string, email: string) {
  const issuer = '3JN Fund';
  return `otpauth://totp/${encodeURIComponent(`${issuer}:${email}`)}?secret=${secret}&issuer=${encodeURIComponent(issuer)}&algorithm=SHA1&digits=6&period=${STEP_SECONDS}`;
}

/* ------------------------------ secret storage ------------------------------ */

const derive = (v: string) => createHash('sha256').update(v).digest();
/** The key secrets are sealed with, then older keys still accepted when reading (so setting a key later breaks nothing). */
const encKeys = () =>
  [process.env.TOTP_ENCRYPTION_KEY, process.env.SESSION_SECRET, `totp|${process.env.DATABASE_URL ?? ''}`]
    .filter((k): k is string => Boolean(k))
    .map(derive);
const encKey = () => encKeys()[0];

export function seal(plain: string) {
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', encKey(), iv);
  const ct = Buffer.concat([c.update(plain, 'utf8'), c.final()]);
  return ['v1', iv.toString('base64url'), ct.toString('base64url'), c.getAuthTag().toString('base64url')].join('.');
}

export function unseal(sealed: string) {
  const [v, iv, ct, tag] = sealed.split('.');
  if (v !== 'v1' || !iv || !ct || !tag) throw new Error('Unknown secret format');
  let last: unknown;
  for (const key of encKeys()) {
    try {
      const d = createDecipheriv('aes-256-gcm', key, Buffer.from(iv, 'base64url'));
      d.setAuthTag(Buffer.from(tag, 'base64url'));
      return Buffer.concat([d.update(Buffer.from(ct, 'base64url')), d.final()]).toString('utf8');
    } catch (e) {
      last = e;
    }
  }
  throw last instanceof Error ? last : new Error('Could not read the secret');
}

/* ------------------------------ recovery codes ------------------------------ */

const normaliseRecovery = (c: string) => c.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
export const hashRecovery = (c: string) => createHash('sha256').update(`recovery|${normaliseRecovery(c)}`).digest('hex');

/** Ten single-use codes like "K7QD-M2XP", for when the phone is lost. */
export function newRecoveryCodes(n = 10) {
  return Array.from({ length: n }, () => {
    const s = base32Encode(randomBytes(5)).slice(0, 8);
    return `${s.slice(0, 4)}-${s.slice(4)}`;
  });
}

/* -------------------------- sign-in challenge token ------------------------- */

const challengeKey = () => process.env.SESSION_SECRET || createHash('sha256').update(`2fa-challenge|${process.env.DATABASE_URL ?? ''}`).digest('hex');
const CHALLENGE_MS = 5 * 60_000;

/**
 * A fingerprint of what the challenge was issued against: a password change, or two-step sign-in being turned off
 * and on again, makes any challenge issued before it useless.
 */
export const challengeStamp = (u: { passwordHash: string | null; totpEnabledAt: Date | null }) =>
  createHash('sha256').update(`${u.passwordHash ?? ''}|${u.totpEnabledAt?.toISOString() ?? ''}`).digest('base64url').slice(0, 16);

/** Proof that the password was right, valid for five minutes, exchanged for a session with a code. */
export function signChallenge(user: { id: string; passwordHash: string | null; totpEnabledAt: Date | null }, now = Date.now()) {
  const payload = `${user.id}.${now + CHALLENGE_MS}.${challengeStamp(user)}`;
  const sig = createHmac('sha256', challengeKey()).update(`2fa|${payload}`).digest('base64url');
  return `${payload}.${sig}`;
}

export function readChallenge(token: string, now = Date.now()) {
  const parts = token.split('.');
  if (parts.length !== 4) return null;
  const [userId, exp, stamp, sig] = parts;
  const want = createHmac('sha256', challengeKey()).update(`2fa|${userId}.${exp}.${stamp}`).digest('base64url');
  if (sig.length !== want.length || !timingSafeEqual(Buffer.from(sig), Buffer.from(want))) return null;
  if (!(Number(exp) > now)) return null;
  return { userId, stamp };
}

/* --------------------------------- checks ---------------------------------- */

type TotpUser = Pick<typeof schema.users.$inferSelect, 'id' | 'totpSecretEnc' | 'totpEnabledAt' | 'totpLastStep' | 'totpRecoveryHashes'>;

/**
 * Checks a code from the authenticator app, or an unused recovery code, and records its use so it cannot be
 * used again (also when two requests race). Returns how it was accepted, or null.
 */
export async function spendSecondFactor(user: TotpUser, code: string): Promise<'app' | 'recovery' | null> {
  if (!user.totpEnabledAt || !user.totpSecretEnc) return null;
  const db = getDb();
  const u = schema.users;
  let secret: string;
  try {
    secret = unseal(user.totpSecretEnc);
  } catch {
    return null;
  }
  const step = matchCode(secret, code, user.totpLastStep);
  if (step !== null) {
    const [ok] = await db
      .update(u)
      .set({ totpLastStep: step })
      .where(and(eq(u.id, user.id), or(isNull(u.totpLastStep), lt(u.totpLastStep, step))))
      .returning({ id: u.id });
    return ok ? 'app' : null;
  }
  const h = hashRecovery(code);
  if (normaliseRecovery(code).length !== 8 || !(user.totpRecoveryHashes ?? []).includes(h)) return null;
  const [ok] = await db
    .update(u)
    .set({ totpRecoveryHashes: sql`coalesce(${u.totpRecoveryHashes}, '[]'::jsonb) - ${h}::text` })
    .where(and(eq(u.id, user.id), sql`${u.totpRecoveryHashes} ? ${h}::text`))
    .returning({ id: u.id });
  return ok ? 'recovery' : null;
}

/** Staff must use two-step sign-in (turn off only for local testing with STAFF_2FA_REQUIRED=false). */
export const staffTwoFactorRequired = () => process.env.STAFF_2FA_REQUIRED !== 'false';
