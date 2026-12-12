import os from 'node:os';
import path from 'node:path';
import { readFileSync } from 'node:fs';
import { Pool } from 'pg';

export const BASE = 'http://localhost:3100';
/** The web app, which serves pages and forwards /api/* to the backend at BASE. */
export const WEB = process.env.API_TEST_TARGET === 'web' ? BASE : 'http://localhost:3101';
export const TEST_DB = process.env.TEST_DATABASE_URL ?? 'postgres://jnfund:jnfund_dev@localhost:5432/jnfund_test';

/** Minimal cookie-aware HTTP client acting like one browser. */
// Each test file starts at a random point, so files never share simulated addresses
// (per-address limits such as sign-ups per hour apply across files on the same server).
let ipCounter = Math.floor(Math.random() * 4_000_000);
export class Client {
  constructor(public base = BASE) {}
  cookie = '';
  /** Each simulated browser gets its own address (the test server sits behind a trusted proxy, which adds it to x-forwarded-for). */
  ip = ((n) => `10.${(n >> 16) & 255}.${(n >> 8) & 255}.${n & 255}`)(ipCounter++);
  async req(method: string, path: string, body?: unknown, headers: Record<string, string> = {}) {
    const isForm = body instanceof FormData;
    const res = await fetch(`${this.base}${path}`, {
      method,
      headers: {
        ...(body !== undefined && !isForm ? { 'Content-Type': 'application/json' } : {}),
        ...(this.cookie ? { Cookie: this.cookie } : {}),
        'x-forwarded-for': this.ip,
        ...headers,
      },
      body: body === undefined ? undefined : isForm ? body : JSON.stringify(body),
      redirect: 'manual',
    });
    const set = res.headers.getSetCookie?.() ?? [];
    for (const c of set) {
      const [pair] = c.split(';');
      const [name, value] = pair.split('=');
      if (name === 'jn_session') this.cookie = value ? `jn_session=${value}` : '';
    }
    const text = await res.text();
    let data: any = text;
    try {
      data = JSON.parse(text);
    } catch {
      // keep text
    }
    return { status: res.status, data, headers: res.headers };
  }
  get = (p: string, h?: Record<string, string>) => this.req('GET', p, undefined, h);
  post = (p: string, b?: unknown, h?: Record<string, string>) => this.req('POST', p, b ?? {}, h);
  put = (p: string, b?: unknown) => this.req('PUT', p, b ?? {});
  patch = (p: string, b?: unknown) => this.req('PATCH', p, b ?? {});
}

let n = 0;
export const uniqueEmail = (prefix = 'user') => `${prefix}.${Date.now()}.${n++}@test.local`;

export async function sql(query: string, params: unknown[] = []) {
  const pool = new Pool({ connectionString: TEST_DB });
  try {
    return (await pool.query(query, params)).rows;
  } finally {
    await pool.end();
  }
}

export async function signup(role: 'INVESTOR' | 'PROJECT_OWNER' = 'INVESTOR', extra: Record<string, unknown> = {}) {
  const c = new Client();
  const email = uniqueEmail(role.toLowerCase());
  const { unconfirmed: _u, ...fields } = extra;
  const r = await c.post('/api/v1/auth/signup', { email, password: 'Secret-pass-1', name: 'Test Person', role, country: 'Kenya', ...fields });
  if (r.status !== 201) throw new Error(`signup failed: ${r.status} ${JSON.stringify(r.data)}`);
  // Test users have confirmed their email (the confirmation flow has its own test in email.test.ts).
  if (!extra.unconfirmed) await sql(`update users set email_verified_at = now() where id = $1`, [r.data.user.id]);
  return { c, email, user: r.data.user };
}

/** Creates a user via sign-up, then gives it a staff role directly in the database. */
export async function staff(role: 'ADMIN' | 'SUPER_ADMIN' | 'COMPLIANCE_OFFICER', opts: { twoStep?: boolean } = {}) {
  const s = await signup('INVESTOR');
  // Staff tools need two-step sign-in; mark it on (its own flow is tested in two-step.test.ts).
  await sql(`update users set role = $1, kyc_status = 'APPROVED', totp_enabled_at = ${opts.twoStep === false ? 'null' : 'now()'} where id = $2`, [role, s.user.id]);
  return s;
}

export async function approveKyc(userId: string) {
  await sql(`update users set kyc_status = 'APPROVED' where id = $1`, [userId]);
}

/** Smallest valid PNG (1x1). */
export const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64');

/** Emails the test servers "send" are written here (EMAIL_OUTBOX_FILE). */
export const OUTBOX = path.join(os.tmpdir(), '3jn-test-outbox.jsonl');
export type SentEmail = { to: string; subject: string; text: string; html?: string; replyTo?: string; from: string };
export function sentEmails(to?: string): SentEmail[] {
  let lines: string[] = [];
  try {
    lines = readFileSync(OUTBOX, 'utf8').split('\n').filter(Boolean);
  } catch {
    return [];
  }
  return lines.map((l) => JSON.parse(l) as SentEmail).filter((m) => !to || m.to === to);
}

/** Uploads a small private file as `who` and returns its id. */
export async function uploadDoc(who: Client, purpose = 'requested_document') {
  const form = new FormData();
  form.append('file', new Blob([PNG], { type: 'image/png' }), 'doc.png');
  form.append('purpose', purpose);
  const r = await who.req('POST', '/api/v1/files', form);
  if (r.status !== 201) throw new Error(`upload failed: ${r.status} ${JSON.stringify(r.data)}`);
  return r.data.id as string;
}

/**
 * What a founder does after a raise succeeds so the payout can go out:
 * upload every requested document (staff accept them) and sign the issuer agreement.
 */
export async function clearPayoutBlockers(founder: Client, admin: Client) {
  const docs = await founder.get('/api/v1/documents');
  for (const r of docs.data.requests.filter((x: any) => x.status === 'REQUESTED' || x.status === 'REJECTED')) {
    const id = await uploadDoc(founder);
    const s = await founder.post(`/api/v1/documents/requests/${r.id}/submit`, { fileIds: [id] });
    if (s.status !== 200) throw new Error(`submit failed: ${JSON.stringify(s.data)}`);
    const a = await admin.post(`/api/v1/admin/documents/requests/${r.id}/review`, { decision: 'ACCEPT' });
    if (a.status !== 200) throw new Error(`accept failed: ${JSON.stringify(a.data)}`);
  }
  for (const a of docs.data.agreements.filter((x: any) => x.status === 'PENDING_SIGNATURE')) {
    const s = await founder.post(`/api/v1/documents/agreements/${a.id}/sign`, { fullName: 'Test Person', agree: true });
    if (s.status !== 200) throw new Error(`sign failed: ${JSON.stringify(s.data)}`);
  }
}
