import { createServer, type Server } from 'node:http';
import { createPrivateKey, createPublicKey, createHash, sign } from 'node:crypto';
import { readFileSync } from 'node:fs';

/**
 * A tiny stand-in for Plaid's API, so bank linking is tested end to end.
 * Public tokens choose the scenario:
 *   public-sandbox-match       holder "Test Person" (matches test users)
 *   public-sandbox-mismatch    holder "Someone Else"
 *   public-sandbox-noidentity  the bank shares no holder names
 */
export const FAKE_PLAID_PORT = 3198;
const key = JSON.parse(readFileSync(new URL('./fake-plaid-key.json', import.meta.url), 'utf8'));
const { note: _note, kid, ...privateJwk } = key;
void _note;
const privateKey = createPrivateKey({ key: privateJwk, format: 'jwk' });
const publicJwk = createPublicKey(privateKey).export({ format: 'jwk' });

export const removedItems: string[] = [];
let n = 0;

const b64url = (b: Buffer | string) => Buffer.from(b).toString('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');

/** Signs a webhook body the way Plaid does (Plaid-Verification header). */
export function signWebhook(body: string, iat = Math.floor(Date.now() / 1000)) {
  const header = b64url(JSON.stringify({ alg: 'ES256', kid, typ: 'JWT' }));
  const claims = b64url(JSON.stringify({ iat, request_body_sha256: createHash('sha256').update(body).digest('hex') }));
  const sig = sign('sha256', Buffer.from(`${header}.${claims}`), { key: privateKey, dsaEncoding: 'ieee-p1363' });
  return `${header}.${claims}.${b64url(sig)}`;
}

const scenario = (token: string) => token.replace(/^access-/, '').replace(/^public-/, '').replace(/-\d+$/, '');

export function startFakePlaid(): Promise<Server> {
  const server = createServer((req, res) => {
    let raw = '';
    req.on('data', (d) => (raw += d));
    req.on('end', () => {
      const body = raw ? JSON.parse(raw) : {};
      const send = (status: number, data: unknown) => {
        res.writeHead(status, { 'content-type': 'application/json' });
        res.end(JSON.stringify(data));
      };
      if (body.client_id !== 'test-client' || body.secret !== 'test-secret') return send(400, { error_code: 'INVALID_API_KEYS', error_message: 'bad keys' });
      switch (req.url) {
        case '/link/token/create':
          return send(200, { link_token: `link-sandbox-${++n}${body.access_token ? '-update' : ''}`, expiration: new Date(Date.now() + 4 * 3600_000).toISOString() });
        case '/item/public_token/exchange': {
          const s = scenario(body.public_token);
          return send(200, { access_token: `access-${s}-${++n}`, item_id: `item-${s}-${n}` });
        }
        case '/accounts/get':
          return send(200, { item: { institution_id: 'ins_109508' }, accounts: [{ account_id: 'acc-checking', name: 'Plaid Checking', mask: '0000', type: 'depository', subtype: 'checking' }] });
        case '/identity/get': {
          const s = scenario(body.access_token);
          if (s === 'sandbox-noidentity') return send(400, { error_code: 'PRODUCTS_NOT_SUPPORTED', error_message: 'no identity' });
          return send(200, { accounts: [{ account_id: 'acc-checking', owners: [{ names: [s === 'sandbox-match' ? 'TEST  PERSON' : 'Someone Else'] }] }] });
        }
        case '/item/remove':
          removedItems.push(body.access_token);
          return send(200, { request_id: 'r' });
        case '/webhook_verification_key/get':
          return send(200, { key: { ...publicJwk, kid, alg: 'ES256', use: 'sig', created_at: 1, expired_at: null } });
        default:
          return send(404, { error_code: 'NOT_FOUND', error_message: req.url });
      }
    });
  });
  return new Promise((resolve) => server.listen(FAKE_PLAID_PORT, '127.0.0.1', () => resolve(server)));
}
