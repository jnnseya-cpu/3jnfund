import 'server-only';
import { AsyncLocalStorage } from 'node:async_hooks';

/**
 * Per-request context for the backend, independent of any web framework.
 * The HTTP layer (route wrapper) opens a context for each request; auth reads
 * the request's cookies and headers from it and queues Set-Cookie headers on it.
 */
type Ctx = { req: Request; setCookies: string[] };
const store = new AsyncLocalStorage<Ctx>();

export function withRequest<T>(req: Request, fn: () => Promise<T>) {
  return store.run({ req, setCookies: [] }, fn).then((value) => ({ value, setCookies: store.getStore()?.setCookies ?? [] }));
}

/** Runs fn inside a context and returns its response with any cookies set during it. */
export async function runInRequest(req: Request, fn: () => Promise<Response>): Promise<Response> {
  const ctx: Ctx = { req, setCookies: [] };
  const res = await store.run(ctx, fn);
  if (!ctx.setCookies.length) return res;
  const headers = new Headers(res.headers);
  for (const c of ctx.setCookies) headers.append('set-cookie', c);
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
}

export function currentRequest(): Request | null {
  return store.getStore()?.req ?? null;
}

export function requestHeader(name: string): string | null {
  return currentRequest()?.headers.get(name) ?? null;
}

export function readCookie(name: string): string | undefined {
  const raw = requestHeader('cookie');
  if (!raw) return undefined;
  for (const part of raw.split(';')) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i).trim() === name) return decodeURIComponent(part.slice(i + 1).trim());
  }
  return undefined;
}

export type CookieOptions = { httpOnly?: boolean; secure?: boolean; sameSite?: 'lax' | 'strict' | 'none'; path?: string; expires?: Date; maxAge?: number };

export function setCookie(name: string, value: string, o: CookieOptions = {}) {
  const ctx = store.getStore();
  if (!ctx) throw new Error('setCookie called outside a request.');
  const parts = [`${name}=${encodeURIComponent(value)}`, `Path=${o.path ?? '/'}`];
  if (o.expires) parts.push(`Expires=${o.expires.toUTCString()}`);
  if (o.maxAge !== undefined) parts.push(`Max-Age=${Math.floor(o.maxAge)}`);
  if (o.httpOnly) parts.push('HttpOnly');
  if (o.secure) parts.push('Secure');
  if (o.sameSite) parts.push(`SameSite=${o.sameSite[0].toUpperCase()}${o.sameSite.slice(1)}`);
  ctx.setCookies.push(parts.join('; '));
}

export function deleteCookie(name: string, path = '/') {
  setCookie(name, '', { path, expires: new Date(0), maxAge: 0 });
}

/* -------------------------------------------------------------------------- */
/* Background work                                                             */
/* -------------------------------------------------------------------------- */

const pending = new Set<Promise<unknown>>();

/**
 * Runs work after the response without blocking it (AI agents, notifications).
 * The standalone server waits for pending work on shutdown; on Vercel the
 * function is kept alive until the work finishes (up to its time limit).
 */
export function background(task: () => Promise<unknown>, label = 'background') {
  const p = (async () => {
    // Let the response go out first.
    await new Promise((r) => setImmediate(r));
    await task();
  })()
    .catch((e) => console.error(`[${label}] failed`, e))
    .finally(() => pending.delete(p));
  pending.add(p);
  // On Vercel, keep the function running until the work finishes (as @vercel/functions' waitUntil does).
  const vercel = (globalThis as Record<symbol, { get?: () => { waitUntil?: (p: Promise<unknown>) => void } | undefined } | undefined>)[
    Symbol.for('@vercel/request-context')
  ];
  vercel?.get?.()?.waitUntil?.(p);
}

export async function drainBackground(timeoutMs = 30_000) {
  const all = Promise.allSettled([...pending]);
  await Promise.race([all, new Promise((r) => setTimeout(r, timeoutMs))]);
}
