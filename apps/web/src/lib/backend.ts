import 'server-only';
import { cookies, headers } from 'next/headers';

/**
 * Server-side access to the 3JN Fund backend service.
 *
 * The web app never imports backend code: server components call the
 * backend's HTTP API, and the browser reaches the same API through the
 * `/api/*` rewrite in next.config.ts.
 */
export const backendUrl = () => {
  const raw = (process.env.BACKEND_URL || 'http://localhost:4000').trim().replace(/\/+$/, '');
  // Hosts often give a private address as host:port (e.g. Render's "jnfund-backend:10000").
  return /^https?:\/\//i.test(raw) ? raw : `http://${raw}`;
};

export class BackendError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

/** Without BACKEND_URL (single-service hosts such as Vercel) the backend runs in this process. */
async function call(path: string, headers: Record<string, string>): Promise<Response> {
  if (!process.env.BACKEND_URL) {
    const { handleRequest } = await import('@3jn/backend/router');
    return handleRequest(new Request(`http://localhost/api${path}`, { headers }));
  }
  return fetch(`${backendUrl()}/api${path}`, { headers, cache: 'no-store' });
}

/**
 * GET a backend API path (e.g. `/v1/projects?limit=60`) as the signed-in
 * visitor: their cookies are forwarded so drafts stay visible to owners.
 * Returns null on 404.
 */
export async function backendGet<T>(path: string, opts: { asVisitor?: boolean } = {}): Promise<T | null> {
  const forward: Record<string, string> = { accept: 'application/json' };
  if (opts.asVisitor) {
    const jar = (await cookies()).toString();
    if (jar) forward.cookie = jar;
    const h = await headers();
    const ip = h.get('x-forwarded-for');
    if (ip) forward['x-forwarded-for'] = ip;
  }
  const res = await call(path, forward);
  if (res.status === 404) return null;
  if (!res.ok) throw new BackendError(res.status, `Backend ${path} returned ${res.status}`);
  return (await res.json()) as T;
}
