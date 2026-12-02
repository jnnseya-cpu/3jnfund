import 'server-only';
import { createHash, randomUUID } from 'node:crypto';
import { inArray, sql } from 'drizzle-orm';
import { getDb, schema } from './db';
import { readCookie, setCookie } from './context';
import { clientIp } from './http';

/**
 * Ask AI pricing:
 * - Visitors who are not signed in may use it free, up to ANON_FREE_USD of AI cost each. After that they are
 *   asked to sign up (new accounts get 100 free AI credits).
 * - Signed-in people pay ASK_AI_ACU credits per answer from their wallet (staff use it free).
 * Credits and allowances are only used by answers that succeed.
 */
export const ASK_AI_ACU = Number(process.env.ASK_AI_ACU ?? 5);
export const ANON_FREE_USD = Number(process.env.ASK_AI_ANON_FREE_USD ?? 0.2);
/** Many people can share one network (mobile carriers, offices): a looser daily cap per network, against abuse. */
export const ANON_NETWORK_DAILY_USD = Number(process.env.ASK_AI_ANON_NETWORK_DAILY_USD ?? 2);

const VISITOR_COOKIE = 'jn_visitor';

/** The keys a visitor's free use is counted under: their browser, and their network for today. */
export function visitorKeys(req: Request) {
  let id = readCookie(VISITOR_COOKIE);
  if (!id || !/^[0-9a-f-]{36}$/i.test(id)) {
    id = randomUUID();
    setCookie(VISITOR_COOKIE, id, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production' && process.env.INSECURE_COOKIES !== 'true',
      sameSite: 'lax',
      path: '/',
      maxAge: 365 * 24 * 3600,
    });
  }
  const ip = clientIp(req);
  const day = new Date().toISOString().slice(0, 10);
  const network = ip ? `ip:${createHash('sha256').update(`${ip}|${process.env.SESSION_SECRET ?? ''}`).digest('hex').slice(0, 40)}:${day}` : null;
  return { visitor: `c:${id}`, network };
}

/** How much free AI the visitor has used (their own, and their network's today). */
export async function anonUsage(keys: { visitor: string; network: string | null }) {
  const want = [keys.visitor, ...(keys.network ? [keys.network] : [])];
  const rows = await getDb().select().from(schema.anonAiUsage).where(inArray(schema.anonAiUsage.visitorKey, want));
  const of = (k: string | null) => rows.find((r) => r.visitorKey === k)?.costUsd ?? 0;
  return { visitorUsd: of(keys.visitor), networkUsd: of(keys.network) };
}

export function anonAllowanceUsed(u: { visitorUsd: number; networkUsd: number }) {
  return u.visitorUsd >= ANON_FREE_USD || u.networkUsd >= ANON_NETWORK_DAILY_USD;
}

export async function recordAnonUse(keys: { visitor: string; network: string | null }, costUsd: number) {
  const cost = Math.max(0, Number.isFinite(costUsd) ? costUsd : 0);
  for (const k of [keys.visitor, keys.network]) {
    if (!k) continue;
    await getDb()
      .insert(schema.anonAiUsage)
      .values({ visitorKey: k, costUsd: cost, messages: 1 })
      .onConflictDoUpdate({
        target: schema.anonAiUsage.visitorKey,
        set: { costUsd: sql`${schema.anonAiUsage.costUsd} + ${cost}`, messages: sql`${schema.anonAiUsage.messages} + 1`, updatedAt: new Date() },
      });
  }
}
