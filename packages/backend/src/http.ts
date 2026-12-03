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

export async function readJson<S extends ZodTypeAny>(req: Request, schema: S): Promise<z.output<S>> {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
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
 * The client's IP, only when running behind a trusted proxy (TRUST_PROXY=true),
 * because these headers are otherwise set by the client and can be forged.
 * Returns null when unknown; per-IP limits are then skipped (per-account limits still apply).
 */
export function clientIp(req: Request): string | null {
  if (process.env.TRUST_PROXY !== 'true' && process.env.VERCEL !== '1') return null;
  const real = req.headers.get('x-real-ip')?.trim();
  if (real) return real.slice(0, 64);
  // The proxy appends the address it saw; the right-most entry is the one it added.
  const xff = req.headers.get('x-forwarded-for')?.split(',').map((s) => s.trim()).filter(Boolean);
  return xff?.length ? xff[xff.length - 1].slice(0, 64) : null;
}

/** Rate-limits by client IP when it is known. */
export async function rateLimitIp(req: Request, bucket: string, limit: number, windowMs: number) {
  const ip = clientIp(req);
  if (ip) await rateLimit(`${bucket}:${ip}`, limit, windowMs);
}
