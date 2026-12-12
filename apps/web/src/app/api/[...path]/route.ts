import { backendUrl } from '@/lib/backend';

/**
 * Every /api/* request goes to the backend, in one of two ways:
 *
 * - BACKEND_URL set (local development, Render, Docker): forwarded over HTTP
 *   to the separate backend service. Bodies are streamed both ways, so file
 *   uploads, Stripe webhooks (raw body) and long AI requests pass through as-is.
 * - BACKEND_URL not set (Vercel, one project): the backend's router runs in
 *   this same function. The backend code is unchanged; only where it runs.
 *
 * Either way the browser only talks to this site, so session cookies stay
 * first-party and no CORS is needed.
 */
export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
// AI research requests can run for several minutes. 300 seconds is the most
// Vercel's Hobby plan allows; on Pro it can be raised to 800.
export const maxDuration = 300;

// Connection-level headers that must not be forwarded.
const HOP = ['connection', 'keep-alive', 'transfer-encoding', 'upgrade', 'proxy-connection', 'te', 'trailer', 'host'];

async function handle(req: Request): Promise<Response> {
  if (!process.env.BACKEND_URL) {
    let handleRequest: (r: Request) => Promise<Response>;
    try {
      ({ handleRequest } = await import('@3jn/backend/router'));
    } catch (e) {
      // The backend could not load (missing setting, file or package): say so instead of an empty 500.
      console.error('[api] backend failed to load', e);
      console.error('[api] start-up failure', errorLine(e), stackFrames(e).join(' | '));
      return Response.json({ error: 'The service could not start. Please try again shortly.', code: 'BACKEND_LOAD_FAILED' }, { status: 500 });
    }
    try {
      return await handleRequest(req);
    } catch (e) {
      console.error('[api] unhandled error', new URL(req.url).pathname, e);
      return Response.json({ error: 'Something went wrong. Please try again.', code: 'INTERNAL' }, { status: 500 });
    }
  }
  return proxy(req);
}

/** Top stack frames (file and function names only), to locate a start-up failure. */
function stackFrames(e: unknown) {
  const stack = e instanceof Error ? e.stack ?? '' : '';
  return stack
    .split('\n')
    .slice(1, 9)
    .map((l) => l.trim().replace(/[a-z]+:\/\/[^\s'"]+/gi, '<url>').slice(0, 200));
}

/** First line of an error, without secrets such as connection strings. */
function errorLine(e: unknown) {
  const msg = e instanceof Error ? `${e.name}: ${e.message}` : String(e);
  return msg.split('\n')[0].replace(/[a-z]+:\/\/[^\s'"]+/gi, '<url>').slice(0, 300);
}

async function proxy(req: Request): Promise<Response> {
  const url = new URL(req.url);
  const headers = new Headers(req.headers);
  for (const h of HOP) headers.delete(h);
  // A visitor could send x-real-ip to pose as any address; only Vercel's edge sets it for real.
  if (process.env.VERCEL !== '1') headers.delete('x-real-ip');
  // The backend checks Origin against the host the browser used.
  const host = req.headers.get('x-forwarded-host') ?? req.headers.get('host') ?? url.host;
  headers.set('x-forwarded-host', host);
  if (!headers.has('x-forwarded-proto')) headers.set('x-forwarded-proto', url.protocol.replace(':', ''));

  const hasBody = !['GET', 'HEAD'].includes(req.method);
  let res: Response;
  try {
    res = await fetch(`${backendUrl()}${url.pathname}${url.search}`, {
      method: req.method,
      headers,
      body: hasBody ? req.body : undefined,
      redirect: 'manual',
      cache: 'no-store',
      signal: req.signal,
      // Required by Node's fetch to stream a request body.
      ...(hasBody ? { duplex: 'half' } : {}),
    } as RequestInit);
  } catch (e) {
    if (req.signal.aborted) return new Response(null, { status: 499 });
    console.error('[api proxy] backend unreachable', e);
    return Response.json({ error: 'The service is temporarily unavailable. Please try again shortly.', code: 'BACKEND_UNAVAILABLE' }, { status: 502 });
  }

  const out = new Headers(res.headers);
  // fetch has already decoded the body.
  for (const h of ['content-encoding', 'content-length', 'transfer-encoding', 'connection', 'keep-alive']) out.delete(h);
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers: out });
}

export { handle as GET, handle as POST, handle as PUT, handle as PATCH, handle as DELETE, handle as HEAD, handle as OPTIONS };
