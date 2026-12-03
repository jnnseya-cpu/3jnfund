import 'server-only';
import { createHash } from 'node:crypto';
import { eq, lt, sql } from 'drizzle-orm';
import { getDb, schema } from '../db';
import { ApiError } from '../http';

/**
 * Rate limits kept in the database, so they hold across every server instance (on Vercel each request can land on a
 * different one, which makes in-memory limits easy to get around). Keys are hashed: no email or IP is stored.
 */
const hashKey = (key: string) => createHash('sha256').update(key).digest('hex');

/** Counts one hit against `key` and returns the count in the current window. */
export async function hit(key: string, windowMs: number) {
  const id = hashKey(key);
  const resetAt = new Date(Date.now() + windowMs);
  const t = schema.rateLimits;
  const [row] = await getDb()
    .insert(t)
    .values({ key: id, count: 1, resetAt })
    .onConflictDoUpdate({
      target: t.key,
      set: {
        count: sql`case when ${t.resetAt} < now() then 1 else ${t.count} + 1 end`,
        resetAt: sql`case when ${t.resetAt} < now() then ${resetAt.toISOString()}::timestamptz else ${t.resetAt} end`,
      },
    })
    .returning({ count: t.count, resetAt: t.resetAt });
  return row;
}

/** The current count for `key` without counting a hit (0 when the window has passed). */
export async function peek(key: string) {
  const [row] = await getDb().select().from(schema.rateLimits).where(eq(schema.rateLimits.key, hashKey(key)));
  return row && row.resetAt > new Date() ? row : null;
}

export async function clear(key: string) {
  await getDb().delete(schema.rateLimits).where(eq(schema.rateLimits.key, hashKey(key)));
}

/** Refuses the request once `key` has been used more than `limit` times in `windowMs`. */
export async function limit(key: string, max: number, windowMs: number) {
  const row = await hit(key, windowMs);
  if (row.count > max) {
    const retry = Math.max(1, Math.ceil((row.resetAt.getTime() - Date.now()) / 1000));
    throw new ApiError(429, `Too many attempts. Please wait ${retry > 90 ? `${Math.ceil(retry / 60)} minutes` : `${retry} seconds`} and try again.`, 'RATE_LIMITED', { retryAfterSeconds: retry });
  }
}

/** Removes expired entries (run by the daily job). */
export async function sweepLimits() {
  await getDb().delete(schema.rateLimits).where(lt(schema.rateLimits.resetAt, new Date(Date.now() - 86400_000)));
}
