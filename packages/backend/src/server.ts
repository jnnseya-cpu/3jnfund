import './load-env';
import './compat';
/**
 * The 3JN Fund backend as a standalone HTTP server. It serves the JSON API under
 * /api (handlers in src/routes) and nothing else. The website (apps/web) talks
 * to it over HTTP. Start with `npm run dev` / `npm start` in this package.
 */
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { Readable } from 'node:stream';
import { handleRequest, ROUTE_COUNT } from './router';
import { drainBackground } from './context';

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
    const method = (req.method ?? 'GET').toUpperCase();
    const hasBody = !['GET', 'HEAD'].includes(method);
    const request = new Request(url, {
      method,
      headers: toHeaders(req.headers),
      body: hasBody ? (Readable.toWeb(req) as unknown as ReadableStream) : undefined,
      // Required by Node when streaming a request body.
      ...(hasBody ? { duplex: 'half' } : {}),
    } as RequestInit);
    await send(out, await handleRequest(request));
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
server.listen(port, host, () => console.log(`3JN Fund backend listening on http://${host}:${port} (${ROUTE_COUNT} API routes)`));

// Finish in-flight requests and background work (AI agents) before exiting.
for (const sig of ['SIGTERM', 'SIGINT'] as const) {
  process.once(sig, () => {
    server.close(() => void drainBackground().finally(() => process.exit(0)));
    setTimeout(() => process.exit(0), 35_000).unref();
  });
}
