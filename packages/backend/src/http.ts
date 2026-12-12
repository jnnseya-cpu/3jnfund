import 'server-only';
import { runInRequest } from './context';
import { ZodError, type ZodTypeAny, type z } from 'zod';
import { limit as durableLimit } from './security/limits';
import { recordError } from './error-watch';

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public code: string = 'ERROR',
    public details?: unknown
  ) {
    super(message);
  }
}

export function json<T>(data: T, init?: number | ResponseInit) {
  return Response.json(data, typeof init === 'number' ? { status: init } : init);
}

/**
 * Rejects cross-site state-changing requests. Browsers always send `Origin` on
 * POST/PUT/PATCH/DELETE; it must match the host serving the API.
 */
function checkOrigin(req: Request) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return;
  const origin = req.headers.get('origin');
  if (!origin) return; // Non-browser clients (curl, server-to-server, tests).
  const host = req.headers.get('x-forwarded-host') ?? req.headers.get('host');
  let originHost: string;
  try {
    originHost = new URL(origin).host;
  } catch {
    throw new ApiError(403, 'Invalid request origin.', 'BAD_ORIGIN');
  }
  const allowed = (process.env.ALLOWED_ORIGINS ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  if (originHost !== host && !allowed.includes(origin)) {
    throw new ApiError(403, 'Invalid request origin.', 'BAD_ORIGIN');
  }
}

type Handler<C> = (req: Request, ctx: C) => Promise<Response>;

/** Wraps a route handler with origin checks and consistent error responses. */
export function route<C = { params: Promise<Record<string, string>> }>(fn: Handler<C>): Handler<C> {
  return (req, ctx) => runInRequest(req, () => handle(req, ctx));
  async function handle(req: Request, ctx: C): Promise<Response> {
    try {
      checkOrigin(req);
      return await fn(req, ctx);
    } catch (err) {
      if (err instanceof ApiError) {
        return json({ error: err.message, code: err.code, details: err.details }, err.status);
      }
      if (err instanceof ZodError) {
        const first = err.issues[0];
        const msg = first ? `${first.path.join('.') || 'input'}: ${first.message}` : 'Invalid input.';
        return json({ error: msg, code: 'VALIDATION_ERROR', details: err.flatten() }, 400);
      }
      console.error('[api] unhandled error', err);
      await recordError({ source: 'server', route: new URL(req.url).pathname, method: req.method, error: err });
      return json({ error: 'Something went wrong. Please try again.', code: 'INTERNAL' }, 500);
    }
  }
}

const MAX_JSON_BYTES = 2_000_000;

export async function readJson<S extends ZodTypeAny>(req: Request, schema: S): Promise<z.output<S>> {
  // No API request needs a large JSON body (files go through the upload route): refuse it before reading it.
  const declared = Number(req.headers.get('content-length') ?? 0);
  if (declared > MAX_JSON_BYTES) throw new ApiError(413, 'This request is too large.', 'TOO_LARGE');
  let body: unknown;
  try {
    const text = await req.text();
    if (text.length > MAX_JSON_BYTES) throw new ApiError(413, 'This request is too large.', 'TOO_LARGE');
    body = JSON.parse(text);
  } catch (e) {
    if (e instanceof ApiError) throw e;
    throw new ApiError(400, 'Request body must be valid JSON.', 'BAD_JSON');
  }
  return schema.parse(body);
}

/* -------------------------------------------------------------------------- */
/* Rate limiter: counts are kept in the database so they hold across every     */
/* server instance; if the database cannot be used it falls back to memory.    */
/* -------------------------------------------------------------------------- */

const buckets = new Map<string, { count: number; resetAt: number }>();

function memoryLimit(key: string, limit: number, windowMs: number) {
  const now = Date.now();
  const b = buckets.get(key);
  if (!b || b.resetAt < now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    if (buckets.size > 10_000) {
      for (const [k, v] of buckets) if (v.resetAt < now) buckets.delete(k);
    }
    return;
  }
  b.count++;
  if (b.count > limit) {
    const retry = Math.ceil((b.resetAt - now) / 1000);
    throw new ApiError(429, `Too many attempts. Please try again in ${retry} seconds.`, 'RATE_LIMITED');
  }
}

export async function rateLimit(key: string, limit: number, windowMs: number) {
  try {
    await durableLimit(key, limit, windowMs);
  } catch (e) {
    if (e instanceof ApiError) throw e;
    memoryLimit(key, limit, windowMs);
  }
}

/**
 * The client's IP, read only from what a trusted proxy set (any header the client sends itself can be forged):
 *  - on Vercel, x-real-ip, which Vercel's edge always overwrites;
 *  - behind another proxy (TRUST_PROXY=true), the header named in TRUSTED_IP_HEADER if set (for example
 *    cf-connecting-ip behind Cloudflare), otherwise the right-most x-forwarded-for entry, the one the proxy added.
 * Returns null when unknown; per-IP limits are then skipped (per-account limits still apply).
 */
export function ipFromHeaders(get: (name: string) => string | null | undefined): string | null {
  const clean = (v: string | null | undefined) => (v ?? '').trim().slice(0, 64) || null;
  if (process.env.VERCEL === '1') return clean(get('x-real-ip')) ?? clean(get('x-forwarded-for')?.split(',')[0]);
  if (process.env.TRUST_PROXY !== 'true') return null;
  const named = process.env.TRUSTED_IP_HEADER?.trim().toLowerCase();
  if (named) return clean(get(named)?.split(',')[0]);
  const xff = get('x-forwarded-for')?.split(',').map((s) => s.trim()).filter(Boolean);
  return xff?.length ? clean(xff[xff.length - 1]) : null;
}

export function clientIp(req: Request): string | null {
  return ipFromHeaders((h) => req.headers.get(h));
}

/** Rate-limits by client IP when it is known. */
export async function rateLimitIp(req: Request, bucket: string, limit: number, windowMs: number) {
  const ip = clientIp(req);
  if (ip) await rateLimit(`${bucket}:${ip}`, limit, windowMs);
}
