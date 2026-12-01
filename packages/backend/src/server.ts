/**
 * The 3JN Fund backend as a standalone HTTP server. It serves the JSON API under
 * /api (handlers in src/routes) and nothing else. The website (apps/web) talks
 * to it over HTTP. Start with `npm run dev` / `npm start` in this package.
 */
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Readable } from 'node:stream';
import { parse } from 'dotenv';
import { ROUTES } from './routes/manifest';
import { drainBackground } from './context';

// Local development: read the repository's .env.local. Real environment variables always win.
for (const file of ['../../.env.local', '../../.env']) {
  const full = resolve(process.cwd(), file);
  if (!existsSync(full)) continue;
  for (const [k, v] of Object.entries(parse(readFileSync(full)))) if (process.env[k] === undefined) process.env[k] = v;
}

type Handler = (req: Request, ctx: { params: Promise<Record<string, string | string[]>> }) => Promise<Response>;
type Segment = { kind: 'static'; value: string } | { kind: 'param'; name: string } | { kind: 'rest'; name: string };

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
    if (ok && i === parts.length) return { mod: r.mod, params };
  }
  return null;
}

function toHeaders(h: IncomingMessage['headers']) {
  const out = new Headers();
  for (const [k, v] of Object.entries(h)) {
    if (v === undefined) continue;
    for (const one of Array.isArray(v) ? v : [v]) out.append(k, one);
  }
  return out;
}

async function send(out: ServerResponse, res: Response) {
  const headers: Record<string, string | string[]> = {};
  res.headers.forEach((v, k) => {
    if (k !== 'set-cookie') headers[k] = v;
  });
  const cookies = res.headers.getSetCookie();
  if (cookies.length) headers['set-cookie'] = cookies;
  out.writeHead(res.status, headers);
  if (!res.body) return out.end();
  Readable.fromWeb(res.body as import('node:stream/web').ReadableStream).pipe(out);
}

const server = createServer(async (req, out) => {
  try {
    const url = new URL(req.url ?? '/', `http://${req.headers.host ?? 'localhost'}`);
    if (url.pathname === '/healthz') {
      out.writeHead(200, { 'content-type': 'application/json' });
      return out.end(JSON.stringify({ ok: true }));
    }
    const found = url.pathname.startsWith('/api/') ? match(url.pathname) : null;
    if (!found) return send(out, Response.json({ error: 'Not found.', code: 'NOT_FOUND' }, { status: 404 }));
    const method = (req.method ?? 'GET').toUpperCase();
    const handler = (found.mod[method] ?? (method === 'HEAD' ? found.mod.GET : undefined)) as Handler | undefined;
    if (!handler) return send(out, Response.json({ error: 'Method not allowed.', code: 'METHOD_NOT_ALLOWED' }, { status: 405 }));

    const hasBody = !['GET', 'HEAD'].includes(method);
    const request = new Request(url, {
      method,
      headers: toHeaders(req.headers),
      body: hasBody ? (Readable.toWeb(req) as unknown as ReadableStream) : undefined,
      // Required by Node when streaming a request body.
      ...(hasBody ? { duplex: 'half' } : {}),
    } as RequestInit);
    await send(out, await handler(request, { params: Promise.resolve(found.params) }));
  } catch (e) {
    console.error('[server] request failed', e);
    if (!out.headersSent) {
      out.writeHead(500, { 'content-type': 'application/json' });
      out.end(JSON.stringify({ error: 'Something went wrong. Please try again.', code: 'INTERNAL' }));
    } else out.destroy();
  }
});

const port = Number(process.env.PORT ?? process.env.BACKEND_PORT ?? 4000);
const host = process.env.HOST ?? '0.0.0.0';
server.listen(port, host, () => console.log(`3JN Fund backend listening on http://${host}:${port} (${ROUTES.length} API routes)`));

// Finish in-flight requests and background work (AI agents) before exiting.
for (const sig of ['SIGTERM', 'SIGINT'] as const) {
  process.once(sig, () => {
    server.close(() => void drainBackground().finally(() => process.exit(0)));
    setTimeout(() => process.exit(0), 35_000).unref();
  });
}
