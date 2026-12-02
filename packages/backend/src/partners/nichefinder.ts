import 'server-only';
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { and, desc, eq, inArray, isNull, or } from 'drizzle-orm';
import { getDb, schema } from '../db';
import { ApiError } from '../http';
import { latestRisks } from '../risk';
import { offerSummary } from '@3jn/shared/deal-terms';

/**
 * Niche Finder (nichefinderhq.com) takes over after a successful raise: go-to-market, setting up and running the
 * business. It is open only to founders whose raise reached its goal. The founder opens a Niche Finder account (its
 * tools use Niche Finder's own credits; 3JN Fund charges nothing) and connects the raise:
 *   - from 3JN Fund: "Connect to Niche Finder" on the dashboard opens Niche Finder with the connection token;
 *   - from Niche Finder: it sends the founder to /dashboard/connect/nichefinder?return_to=...&state=...; the founder
 *     approves one of their successful raises and is sent back to Niche Finder with the token.
 * Niche Finder's server then reads the raise (and later updates) with the shared NICHEFINDER_API_KEY, until the
 * founder disconnects. Only the token's hash is stored.
 */
export const NICHEFINDER_URL = process.env.NICHEFINDER_URL ?? 'https://nichefinderhq.com';
/** A connection lasts until the founder disconnects; this is only a safety limit. */
const VALID_DAYS = 365;
const hash = (token: string) => createHash('sha256').update(token).digest('hex');

/** True when the raise reached its goal, so the founder can use Niche Finder with it. */
export const isSuccessful = (p: { status: string; outcome: string | null }) => p.status === 'FUNDED' || p.outcome === 'SUCCESS';

async function ownFundedProject(userId: string, projectId: string) {
  const [p] = await getDb()
    .select()
    .from(schema.projects)
    .where(and(eq(schema.projects.id, projectId), eq(schema.projects.ownerId, userId)));
  if (!p) throw new ApiError(404, 'Raise not found.', 'NOT_FOUND');
  if (!isSuccessful(p)) throw new ApiError(409, 'Niche Finder is for raises that reached their goal. This raise has not reached its goal.', 'NOT_FUNDED');
  return p;
}

/**
 * Where Niche Finder may send the founder back to: only its own site (https, same domain or a subdomain),
 * so a connection token can never be sent to anyone else.
 */
export function safeReturnTo(raw: string | null | undefined) {
  if (!raw) return null;
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return null;
  }
  const base = new URL(NICHEFINDER_URL).hostname.replace(/^www\./, '');
  const host = u.hostname.toLowerCase();
  const local = process.env.NODE_ENV !== 'production' && (host === 'localhost' || host === '127.0.0.1');
  if (!local && u.protocol !== 'https:') return null;
  if (!local && host !== base && !host.endsWith(`.${base}`)) return null;
  return u;
}

/** Everything Niche Finder needs to continue from the raise: the business, the money, the plan and the risks. */
export async function raisePack(projectId: string) {
  const db = getDb();
  const [row] = await db
    .select({ p: schema.projects, ownerName: schema.users.name, ownerEmail: schema.users.email, ownerCountry: schema.users.country })
    .from(schema.projects)
    .innerJoin(schema.users, eq(schema.projects.ownerId, schema.users.id))
    .where(eq(schema.projects.id, projectId));
  if (!row) throw new ApiError(404, 'Raise not found.', 'NOT_FOUND');
  const p = row.p;
  const risk = (await latestRisks([p.id], true)).get(p.id);
  return {
    source: '3jnfund',
    version: 1,
    generatedAt: new Date().toISOString(),
    projectId: p.id,
    founder: { name: p.founderName || row.ownerName, email: row.ownerEmail, country: row.ownerCountry, profile: p.founderProfile },
    business: {
      name: p.title,
      sector: p.category,
      country: p.location,
      stage: p.investmentStage,
      summary: p.shortSummary,
      description: p.fullDescription,
      raisePage: `${process.env.NEXT_PUBLIC_SITE_URL ?? 'https://www.3jncrowdfunding.com'}/projects/${p.slug}`,
    },
    raise: {
      currency: p.currency,
      dealType: p.type === 'Equity' ? 'equity' : 'revenue_share',
      offer: offerSummary({ ...p, type: p.type, fundingTarget: p.fundingTarget }),
      amountRequested: p.fundingRequestAmount,
      target: p.fundingTarget,
      raised: p.raisedAmount,
      investors: p.investorCount,
      closedAt: p.closedAt?.toISOString() ?? null,
      equityOffered: p.type === 'Equity' ? p.equityOffered : null,
      revenueShare: p.type === 'Royalty' ? { percent: p.profitShareOffered, repaymentCap: p.royaltyRepaymentCap, termMonths: p.royaltyTermMonths, payoutFrequency: p.royaltyPayoutFrequency } : null,
    },
    plan: {
      useOfFunds: p.useOfFunds,
      revenueForecast: p.revenueForecast,
      expenseForecast: p.expenseForecast,
      profitForecast: p.profitForecast,
      cashFlowForecast: p.cashFlowForecast,
      breakEven: p.breakEvenAnalysis,
      investorReturns: p.investorReturnSimulation,
      pitch: { headline: p.campaignHeadline, short: p.campaignShortPitch, full: p.campaignFullPitch, faq: p.investorFaq, riskNote: p.campaignRiskNote },
    },
    risk: risk ? { level: risk.level, score: risk.score, summary: risk.summary, keyRisks: risk.keyRisks ?? [], questionsForFounder: risk.questionsForFounder ?? [] } : null,
    // Scored the same way as Niche Finder (confidence, six components, founder fit); null until the AI reviewer has run.
    readiness: p.readiness ?? null,
  };
}

const active = and(isNull(schema.partnerHandoffs.revokedAt), eq(schema.partnerHandoffs.partner, 'nichefinder'));

/**
 * Connects a successful raise to Niche Finder and returns where to send the founder: back to Niche Finder's
 * `returnTo` page when Niche Finder started the connection, otherwise Niche Finder's site. Connecting again
 * replaces the previous connection.
 */
export async function createHandoff(userId: string, projectId: string, opts: { returnTo?: string | null; state?: string | null } = {}) {
  const p = await ownFundedProject(userId, projectId);
  const back = opts.returnTo ? safeReturnTo(opts.returnTo) : null;
  if (opts.returnTo && !back) throw new ApiError(400, 'This connection request did not come from Niche Finder.', 'BAD_RETURN_TO');
  const db = getDb();
  await db.update(schema.partnerHandoffs).set({ revokedAt: new Date() }).where(and(active, eq(schema.partnerHandoffs.projectId, p.id)));
  const token = randomBytes(24).toString('base64url');
  const expiresAt = new Date(Date.now() + VALID_DAYS * 24 * 3600_000);
  await db.insert(schema.partnerHandoffs).values({ partner: 'nichefinder', tokenHash: hash(token), projectId: p.id, userId, expiresAt });
  const url = back ?? new URL(NICHEFINDER_URL);
  url.searchParams.set('from', '3jnfund');
  url.searchParams.set('handoff', token);
  if (back && opts.state) url.searchParams.set('state', opts.state.slice(0, 200));
  if (!back) {
    url.searchParams.set('utm_source', '3jnfund');
    url.searchParams.set('utm_medium', 'referral');
    url.searchParams.set('utm_campaign', 'funded_raise');
  }
  return { url: url.toString(), token, expiresAt: expiresAt.toISOString() };
}

/** The founder's successful raises and whether each is connected to Niche Finder. */
export async function connections(userId: string) {
  const db = getDb();
  const projects = await db
    .select({ id: schema.projects.id, title: schema.projects.title, status: schema.projects.status, outcome: schema.projects.outcome, raised: schema.projects.raisedAmount, currency: schema.projects.currency })
    .from(schema.projects)
    .where(and(eq(schema.projects.ownerId, userId), or(eq(schema.projects.status, 'FUNDED'), eq(schema.projects.outcome, 'SUCCESS'))));
  const ids = projects.map((p) => p.id);
  const links = ids.length
    ? await db.select().from(schema.partnerHandoffs).where(and(active, inArray(schema.partnerHandoffs.projectId, ids))).orderBy(desc(schema.partnerHandoffs.createdAt))
    : [];
  return projects.map((p) => {
    const link = links.find((l) => l.projectId === p.id && l.expiresAt > new Date());
    return {
      projectId: p.id,
      title: p.title,
      raised: p.raised,
      currency: p.currency,
      connected: Boolean(link),
      connectedAt: link?.createdAt.toISOString() ?? null,
      // Niche Finder has read the raise at least once: the founder's venture exists there.
      linkedByNicheFinder: Boolean(link?.firstReadAt),
      lastSyncedAt: link?.lastReadAt?.toISOString() ?? null,
    };
  });
}

/** The founder disconnects a raise: Niche Finder can no longer read it. */
export async function disconnect(userId: string, projectId: string) {
  await ownFundedProject(userId, projectId);
  const r = await getDb()
    .update(schema.partnerHandoffs)
    .set({ revokedAt: new Date() })
    .where(and(active, eq(schema.partnerHandoffs.projectId, projectId), eq(schema.partnerHandoffs.userId, userId)))
    .returning({ id: schema.partnerHandoffs.id });
  return { disconnected: r.length };
}

/** For the founder's own download: their raise pack. */
export async function ownRaisePack(userId: string, projectId: string) {
  const p = await ownFundedProject(userId, projectId);
  return raisePack(p.id);
}

/** Niche Finder's server reads a connected raise with the shared key (first import and later updates). */
export async function readHandoff(authorization: string | null, token: string) {
  const key = process.env.NICHEFINDER_API_KEY;
  if (!key) throw new ApiError(503, 'The Niche Finder connection is not set up on 3JN Fund yet.', 'NOT_CONFIGURED');
  const given = (authorization ?? '').replace(/^Bearer\s+/i, '');
  const a = Buffer.from(given);
  const b = Buffer.from(key);
  if (a.length !== b.length || !timingSafeEqual(a, b)) throw new ApiError(401, 'Invalid API key.', 'UNAUTHORIZED');
  if (!/^[A-Za-z0-9_-]{20,64}$/.test(token)) throw new ApiError(404, 'Connection not found.', 'NOT_FOUND');
  const db = getDb();
  const [h] = await db.select().from(schema.partnerHandoffs).where(eq(schema.partnerHandoffs.tokenHash, hash(token)));
  if (!h || h.partner !== 'nichefinder') throw new ApiError(404, 'Connection not found.', 'NOT_FOUND');
  if (h.revokedAt) throw new ApiError(410, 'The founder disconnected this raise from Niche Finder, or connected it again with a new link.', 'DISCONNECTED');
  if (h.expiresAt < new Date()) throw new ApiError(410, 'This connection has expired. The founder can connect again from their 3JN Fund dashboard.', 'EXPIRED');
  const now = new Date();
  await db
    .update(schema.partnerHandoffs)
    .set({ readCount: h.readCount + 1, firstReadAt: h.firstReadAt ?? now, lastReadAt: now })
    .where(eq(schema.partnerHandoffs.id, h.id));
  return raisePack(h.projectId);
}
