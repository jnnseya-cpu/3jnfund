import { z } from 'zod';
import { route, json, readJson, rateLimitIp } from '@3jn/backend/http';
import { recordError } from '@3jn/backend/error-watch';

const body = z.object({
  message: z.string().max(2000),
  name: z.string().max(120).optional(),
  stack: z.string().max(8000).optional(),
  /** The page path where it happened (query strings are dropped). */
  page: z.string().max(500),
});

/** Errors from visitors' browsers. Anyone can send one, so it is rate-limited and stored only as scrubbed text. */
export const POST = route(async (req) => {
  await rateLimitIp(req, 'client-errors', 20, 10 * 60_000);
  const b = await readJson(req, body);
  await recordError({ source: 'client', route: b.page.startsWith('/') ? b.page : '/', method: null, error: { name: b.name ?? 'Error', message: b.message, stack: b.stack } });
  return json({ ok: true }, 202);
});
