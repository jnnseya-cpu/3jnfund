import 'server-only';
import { createCipheriv, createDecipheriv, createHash, createPublicKey, hkdfSync, randomBytes, timingSafeEqual, verify, type JsonWebKey } from 'node:crypto';

/**
 * Plaid bank linking (specification section 41): link token, public token
 * exchange, encrypted access token, account and ownership verification,
 * reconnect, consent and verified webhooks. Bank linking is not payment or
 * custody: money still moves only through Stripe.
 *
 * Active only when PLAID_CLIENT_ID and PLAID_SECRET are set. Settings:
 *   PLAID_ENV        sandbox (default) or production
 *   PLAID_TOKEN_KEY  optional 32-byte key (base64) for encrypting access tokens;
 *                    derived from PLAID_SECRET when not set
 *   PLAID_BASE_URL   tests only: a fake Plaid server
 */
export const plaidEnabled = () => Boolean(process.env.PLAID_CLIENT_ID && process.env.PLAID_SECRET);

const BASES: Record<string, string> = { sandbox: 'https://sandbox.plaid.com', production: 'https://production.plaid.com' };
const baseUrl = () => process.env.PLAID_BASE_URL || BASES[process.env.PLAID_ENV ?? 'sandbox'] || BASES.sandbox;

/** Countries where Plaid Link works, by the country names the platform stores. */
const PLAID_COUNTRIES: Record<string, string> = {
  'United States': 'US', Canada: 'CA', 'United Kingdom': 'GB', Ireland: 'IE', France: 'FR', Spain: 'ES', Netherlands: 'NL',
  Germany: 'DE', Italy: 'IT', Poland: 'PL', Denmark: 'DK', Norway: 'NO', Sweden: 'SE', Estonia: 'EE', Lithuania: 'LT',
  Latvia: 'LV', Portugal: 'PT', Belgium: 'BE',
};
export const plaidCountryCode = (country: string | null | undefined) => (country ? PLAID_COUNTRIES[country] ?? null : null);

export class PlaidError extends Error {
  constructor(public code: string, message: string, public status = 502) {
    super(message);
  }
}

async function call<T>(path: string, body: Record<string, unknown>): Promise<T> {
  const res = await fetch(`${baseUrl()}${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ client_id: process.env.PLAID_CLIENT_ID, secret: process.env.PLAID_SECRET, ...body }),
    signal: AbortSignal.timeout(20_000),
  });
  const data = (await res.json().catch(() => ({}))) as T & { error_code?: string; error_message?: string; display_message?: string | null };
  if (!res.ok) {
    console.error(`[plaid] ${path} failed: ${data.error_code} ${data.error_message}`);
    throw new PlaidError(data.error_code ?? 'PLAID_ERROR', data.display_message || 'The bank connection service could not complete this. Please try again.');
  }
  return data;
}

export type PlaidAccount = { account_id: string; name: string; mask: string | null; type: string; subtype: string | null };

export const plaid = {
  /** New link, or update mode (reconnect) when an access token is given. */
  linkToken: (o: { userId: string; countryCode: string; webhook: string; accessToken?: string }) =>
    call<{ link_token: string; expiration: string }>('/link/token/create', {
      client_name: '3JN Fund',
      language: 'en',
      country_codes: [o.countryCode],
      user: { client_user_id: o.userId },
      webhook: o.webhook,
      ...(o.accessToken ? { access_token: o.accessToken } : { products: ['auth'], required_if_supported_products: ['identity'] }),
    }),
  exchange: (publicToken: string) => call<{ access_token: string; item_id: string }>('/item/public_token/exchange', { public_token: publicToken }),
  accounts: (accessToken: string) =>
    call<{ accounts: PlaidAccount[]; item: { institution_id?: string | null } }>('/accounts/get', { access_token: accessToken }),
  /** Account holders' names; not every bank or country provides them. */
  identity: async (accessToken: string, accountId: string): Promise<string[] | null> => {
    try {
      const r = await call<{ accounts: { account_id: string; owners: { names: string[] }[] }[] }>('/identity/get', {
        access_token: accessToken,
        options: { account_ids: [accountId] },
      });
      return r.accounts.find((a) => a.account_id === accountId)?.owners.flatMap((o) => o.names) ?? [];
    } catch {
      return null;
    }
  },
  remove: (accessToken: string) => call<{ request_id: string }>('/item/remove', { access_token: accessToken }),
  webhookKey: (keyId: string) => call<{ key: JsonWebKey & { kid: string; expired_at: number | null } }>('/webhook_verification_key/get', { key_id: keyId }),
};

/* ------------------------------------------------------------------ */
/* Access tokens are stored encrypted (AES-256-GCM).                    */
/* ------------------------------------------------------------------ */

function tokenKey(): Buffer {
  const explicit = process.env.PLAID_TOKEN_KEY;
  if (explicit) {
    const k = Buffer.from(explicit, 'base64');
    if (k.length !== 32) throw new Error('PLAID_TOKEN_KEY must be 32 bytes, base64-encoded.');
    return k;
  }
  if (!process.env.PLAID_SECRET) throw new Error('Plaid is not configured.');
  return Buffer.from(hkdfSync('sha256', process.env.PLAID_SECRET, '3jn-plaid', 'access-token-encryption', 32));
}

export function encryptToken(plain: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', tokenKey(), iv);
  const ct = Buffer.concat([c.update(plain, 'utf8'), c.final()]);
  return ['v1', iv.toString('base64'), c.getAuthTag().toString('base64'), ct.toString('base64')].join(':');
}

export function decryptToken(stored: string): string {
  const [v, iv, tag, ct] = stored.split(':');
  if (v !== 'v1' || !iv || !tag || !ct) throw new Error('Unknown token format.');
  const d = createDecipheriv('aes-256-gcm', tokenKey(), Buffer.from(iv, 'base64'));
  d.setAuthTag(Buffer.from(tag, 'base64'));
  return Buffer.concat([d.update(Buffer.from(ct, 'base64')), d.final()]).toString('utf8');
}

/* ------------------------------------------------------------------ */
/* Ownership: do the bank's account-holder names match the user?       */
/* ------------------------------------------------------------------ */

const words = (s: string) =>
  s.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z\s]/g, ' ').split(/\s+/).filter((w) => w.length > 1);

export type Ownership = 'VERIFIED' | 'MISMATCH' | 'UNAVAILABLE';

/**
 * VERIFIED when one holder name contains the user's first and last names
 * (in any order, ignoring accents, case and middle names); UNAVAILABLE when the
 * bank gave no names.
 */
export function matchOwnership(userName: string, ownerNames: string[] | null): Ownership {
  if (!ownerNames?.length) return 'UNAVAILABLE';
  const mine = words(userName);
  if (!mine.length) return 'MISMATCH';
  const needed = mine.length === 1 ? mine : [mine[0], mine[mine.length - 1]];
  return ownerNames.some((n) => {
    const theirs = new Set(words(n));
    return needed.every((w) => theirs.has(w));
  })
    ? 'VERIFIED'
    : 'MISMATCH';
}

/* ------------------------------------------------------------------ */
/* Webhook verification (Plaid-Verification header, ES256 JWT).        */
/* ------------------------------------------------------------------ */

const keyCache = new Map<string, JsonWebKey & { expired_at: number | null }>();
const b64url = (s: string) => Buffer.from(s.replace(/-/g, '+').replace(/_/g, '/'), 'base64');

/** True when the JWT was signed by Plaid, is recent, and covers exactly this body. */
export async function verifyPlaidWebhook(jwt: string | null, rawBody: string, getKey = (kid: string) => plaid.webhookKey(kid).then((r) => r.key)): Promise<boolean> {
  if (!jwt) return false;
  const parts = jwt.split('.');
  if (parts.length !== 3) return false;
  let header: { alg?: string; kid?: string };
  let claims: { iat?: number; request_body_sha256?: string };
  try {
    header = JSON.parse(b64url(parts[0]).toString('utf8'));
    claims = JSON.parse(b64url(parts[1]).toString('utf8'));
  } catch {
    return false;
  }
  if (header.alg !== 'ES256' || !header.kid) return false;
  let jwk = keyCache.get(header.kid);
  if (!jwk) {
    try {
      jwk = await getKey(header.kid);
    } catch {
      return false;
    }
    keyCache.set(header.kid, jwk);
  }
  if (jwk.expired_at) return false;
  const { expired_at: _expired, ...publicJwk } = jwk;
  void _expired;
  const ok = verify('sha256', Buffer.from(`${parts[0]}.${parts[1]}`), { key: createPublicKey({ key: publicJwk, format: 'jwk' }), dsaEncoding: 'ieee-p1363' }, b64url(parts[2]));
  if (!ok) return false;
  if (!claims.iat || Math.abs(Date.now() / 1000 - claims.iat) > 5 * 60) return false;
  const expected = createHash('sha256').update(rawBody).digest('hex');
  const got = claims.request_body_sha256 ?? '';
  return got.length === expected.length && timingSafeEqual(Buffer.from(got), Buffer.from(expected));
}
