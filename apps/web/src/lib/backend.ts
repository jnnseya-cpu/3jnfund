import 'server-only';
import { cookies, headers } from 'next/headers';

/**
 * Server-side access to the 3JN Fund backend service.
 *
 * The web app never imports backend code: server components call the
 * backend's HTTP API, and the browser reaches the same API through the
 * `/api/*` rewrite in next.config.ts.
 */
export const backendUrl = () => (process.env.BACKEND_URL || 'http://localhost:4000').replace(/\/+$/, '');

export class BackendError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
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
  const res = await fetch(`${backendUrl()}/api${path}`, { headers: forward, cache: 'no-store' });
  if (res.status === 404) return null;
  if (!res.ok) throw new BackendError(res.status, `Backend ${path} returned ${res.status}`);
  return (await res.json()) as T;
}
