/**
 * The backend's API as one function: a Web `Request` in, a `Response` out.
 * Used by the standalone server (server.ts) and, on hosts that run a single
 * service such as Vercel, by the website's /api route.
 */
import './compat';
import { ROUTES } from './routes/manifest';

type Handler = (req: Request, ctx: { params: Promise<Record<string, string | string[]>> }) => Promise<Response>;
type Segment = { kind: 'static'; value: string } | { kind: 'param'; name: string } | { kind: 'rest'; name: string };

export const ROUTE_COUNT = ROUTES.length;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Static segments win over [param], which wins over [...rest] (the same rules as the file layout implies). */
const table = ROUTES.map((r) => ({
  ...r,
  segments: r.pattern.split('/').filter(Boolean).map((s): Segment => {
    const rest = /^\[\.\.\.(\w+)\]$/.exec(s);
    if (rest) return { kind: 'rest', name: rest[1] };
    const param = /^\[(\w+)\]$/.exec(s);
    return param ? { kind: 'param', name: param[1] } : { kind: 'static', value: s };
  }),
})).sort((a, b) => {
  const rank = (s: Segment) => (s.kind === 'static' ? 0 : s.kind === 'param' ? 1 : 2);
  for (let i = 0; i < Math.max(a.segments.length, b.segments.length); i++) {
    const x = a.segments[i], y = b.segments[i];
    if (!x) return 1;
    if (!y) return -1;
    if (rank(x) !== rank(y)) return rank(x) - rank(y);
  }
  return 0;
});

function match(pathname: string) {
  const parts = pathname.split('/').filter(Boolean).map((p) => {
    try {
      return decodeURIComponent(p);
    } catch {
      return p;
    }
  });
  for (const r of table) {
    const params: Record<string, string | string[]> = {};
    let ok = true;
    let i = 0;
    for (; i < r.segments.length; i++) {
      const s = r.segments[i];
      if (s.kind === 'rest') {
        if (i >= parts.length) ok = false;
        else params[s.name] = parts.slice(i);
        i = parts.length;
        break;
      }
      if (i >= parts.length) { ok = false; break; }
      if (s.kind === 'static' && s.value !== parts[i]) { ok = false; break; }
      if (s.kind === 'param') params[s.name] = parts[i];
    }
    // Every [id] in the API is a UUID: anything else is simply not found (it never reaches the database).
    if (ok && i === parts.length && typeof params.id === 'string' && !UUID.test(params.id)) return null;
    if (ok && i === parts.length) return { mod: r.mod, params };
  }
  return null;
}

/** Handles one API request (paths under /api). */
export async function handleRequest(request: Request): Promise<Response> {
  const url = new URL(request.url);
  if (url.pathname === '/healthz') return Response.json({ ok: true });
  const found = url.pathname.startsWith('/api/') ? match(url.pathname) : null;
  if (!found) return Response.json({ error: 'Not found.', code: 'NOT_FOUND' }, { status: 404 });
  const method = request.method.toUpperCase();
  const handler = (found.mod[method] ?? (method === 'HEAD' ? found.mod.GET : undefined)) as Handler | undefined;
  if (!handler) return Response.json({ error: 'Method not allowed.', code: 'METHOD_NOT_ALLOWED' }, { status: 405 });
  return handler(request, { params: Promise.resolve(found.params) });
}
