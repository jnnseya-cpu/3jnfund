import 'server-only';
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { and, eq } from 'drizzle-orm';
import { getDb, schema } from '../db';
import { ApiError } from '../http';
import { latestRisks } from '../risk';
import { offerSummary } from '@3jn/shared/deal-terms';

/**
 * Niche Finder (nichefinderhq.com) helps founders turn a plan into action. After a successful raise on
 * 3JN Fund, the founder can carry the raise over in one click:
 *   1. The founder clicks "Continue on Niche Finder": we create a one-time link (valid 30 days) and open
 *      nichefinderhq.com with its token.
 *   2. Niche Finder's server fetches the raise: GET /api/v1/partners/nichefinder/handoff/{token} with
 *      "Authorization: Bearer <NICHEFINDER_API_KEY>" (the same secret set on both platforms).
 * Only the founder can create the link, only for their own funded raise; only the token's hash is stored.
 */
export const NICHEFINDER_URL = process.env.NICHEFINDER_URL ?? 'https://nichefinderhq.com';
const VALID_DAYS = 30;
const hash = (token: string) => createHash('sha256').update(token).digest('hex');

/** True when the raise succeeded, so the founder can carry it over. */
export const isSuccessful = (p: { status: string; outcome: string | null }) => p.status === 'FUNDED' || p.outcome === 'SUCCESS';

async function ownFundedProject(userId: string, projectId: string) {
  const [p] = await getDb()
    .select()
    .from(schema.projects)
    .where(and(eq(schema.projects.id, projectId), eq(schema.projects.ownerId, userId)));
  if (!p) throw new ApiError(404, 'Raise not found.', 'NOT_FOUND');
  if (!isSuccessful(p)) throw new ApiError(409, 'Only a successful raise can be carried over to Niche Finder.', 'NOT_FUNDED');
  return p;
}

/** Everything a planning tool needs to continue from the raise: the business, the money, the plan and the risks. */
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
  };
}

/** The founder's one-time link to continue on Niche Finder. */
export async function createHandoff(userId: string, projectId: string) {
  const p = await ownFundedProject(userId, projectId);
  const token = randomBytes(24).toString('base64url');
  const expiresAt = new Date(Date.now() + VALID_DAYS * 24 * 3600_000);
  await getDb().insert(schema.partnerHandoffs).values({ partner: 'nichefinder', tokenHash: hash(token), projectId: p.id, userId, expiresAt });
  const url = new URL(NICHEFINDER_URL);
  url.searchParams.set('from', '3jnfund');
  url.searchParams.set('handoff', token);
  url.searchParams.set('utm_source', '3jnfund');
  url.searchParams.set('utm_medium', 'referral');
  url.searchParams.set('utm_campaign', 'funded_raise');
  return { url: url.toString(), token, expiresAt: expiresAt.toISOString() };
}

/** For the founder's own download: their raise pack, whatever Niche Finder supports. */
export async function ownRaisePack(userId: string, projectId: string) {
  const p = await ownFundedProject(userId, projectId);
  return raisePack(p.id);
}

/** Niche Finder's server reads a hand-off with the shared key. */
export async function readHandoff(authorization: string | null, token: string) {
  const key = process.env.NICHEFINDER_API_KEY;
  if (!key) throw new ApiError(503, 'The Niche Finder connection is not set up on 3JN Fund yet.', 'NOT_CONFIGURED');
  const given = (authorization ?? '').replace(/^Bearer\s+/i, '');
  const a = Buffer.from(given);
  const b = Buffer.from(key);
  if (a.length !== b.length || !timingSafeEqual(a, b)) throw new ApiError(401, 'Invalid API key.', 'UNAUTHORIZED');
  if (!/^[A-Za-z0-9_-]{20,64}$/.test(token)) throw new ApiError(404, 'Hand-off not found.', 'NOT_FOUND');
  const db = getDb();
  const [h] = await db.select().from(schema.partnerHandoffs).where(eq(schema.partnerHandoffs.tokenHash, hash(token)));
  if (!h || h.partner !== 'nichefinder') throw new ApiError(404, 'Hand-off not found.', 'NOT_FOUND');
  if (h.expiresAt < new Date()) throw new ApiError(410, 'This hand-off link has expired. The founder can create a new one from their dashboard.', 'EXPIRED');
  await db
    .update(schema.partnerHandoffs)
    .set({ readCount: h.readCount + 1, firstReadAt: h.firstReadAt ?? new Date() })
    .where(eq(schema.partnerHandoffs.id, h.id));
  return raisePack(h.projectId);
}
