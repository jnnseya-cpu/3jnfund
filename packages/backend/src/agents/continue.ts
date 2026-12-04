import 'server-only';
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';

/**
 * Long AI jobs each need their own server request: on Vercel one request (with its background work) stops after
 * 300 seconds, so two research-heavy agents run back to back in one request can never both finish. This starts an
 * agent in a fresh request of our own server, signed so nobody else can trigger it.
 */
export const CONTINUABLE_AGENTS = ['listing-review', 'risk-assessor', 'translate'] as const;
export type ContinuableAgent = (typeof CONTINUABLE_AGENTS)[number];

function key() {
  // CRON_SECRET when set; otherwise derived from the database address, which every deployment has and keeps private.
  return process.env.CRON_SECRET || createHash('sha256').update(`3jn-internal|${process.env.DATABASE_URL ?? ''}`).digest('hex');
}

const sign = (agent: string, subjectId: string, ts: number) => createHmac('sha256', key()).update(`${agent}|${subjectId}|${ts}`).digest('hex');

export function verifyContinue(agent: string, subjectId: string, ts: number, sig: string) {
  if (!Number.isFinite(ts) || Math.abs(Date.now() - ts) > 5 * 60_000) return false;
  const want = Buffer.from(sign(agent, subjectId, ts));
  const got = Buffer.from(String(sig));
  return want.length === got.length && timingSafeEqual(want, got);
}

/** Our own address for internal requests, or null when we cannot call ourselves (then the caller runs inline). */
function selfUrl() {
  if (process.env.INTERNAL_BASE_URL) return process.env.INTERNAL_BASE_URL.replace(/\/+$/, '');
  // The production domain (deployment URLs can be behind Vercel's login protection).
  if (process.env.VERCEL && process.env.VERCEL_PROJECT_PRODUCTION_URL) return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`;
  return null;
}

/**
 * Starts an agent in a new request. Returns false if that was not possible, so the caller can run it itself.
 */
export async function continueInNewRequest(agent: ContinuableAgent, subjectId: string) {
  const base = selfUrl();
  if (!base) return false;
  const ts = Date.now();
  try {
    const res = await fetch(`${base}/api/v1/agents/continue`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ agent, subjectId, ts, sig: sign(agent, subjectId, ts) }),
      signal: AbortSignal.timeout(20_000),
    });
    return res.ok;
  } catch (e) {
    console.error('[agents] could not start a new request for', agent, e instanceof Error ? e.message : e);
    return false;
  }
}
