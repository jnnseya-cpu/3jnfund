import { backendUrl } from '@/lib/backend';

/**
 * Forwards every /api/* request to the backend service (BACKEND_URL).
 *
 * The browser only ever talks to this web app, so session cookies stay
 * first-party and no CORS is needed. Bodies are streamed both ways, so file
 * uploads, Stripe webhooks (raw body) and long AI requests pass through as-is.
 */
export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
// AI research requests can run for several minutes.
export const maxDuration = 900;

// Connection-level headers that must not be forwarded.
const HOP = ['connection', 'keep-alive', 'transfer-encoding', 'upgrade', 'proxy-connection', 'te', 'trailer', 'host'];

async function proxy(req: Request): Promise<Response> {
  const url = new URL(req.url);
  const headers = new Headers(req.headers);
  for (const h of HOP) headers.delete(h);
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

export { proxy as GET, proxy as POST, proxy as PUT, proxy as PATCH, proxy as DELETE, proxy as HEAD, proxy as OPTIONS };
