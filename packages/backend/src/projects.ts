import { cleanVisuals } from '@3jn/shared/visuals';
import { publicReadiness } from '@3jn/shared/readiness';
import 'server-only';
import slugify from 'slugify';
import { and, eq, isNull } from 'drizzle-orm';
import { randomBytes } from 'node:crypto';
import { getDb, schema } from './db';
import type { ProjectRow } from './db/schema';

/** Shape expected by the frontend (`Project` in src/lib/types.ts). */
export function toPublicProject(p: ProjectRow, ownerName = '') {
  return {
    id: p.id,
    ownerId: p.ownerId,
    ownerName,
    status: p.status,
    slug: p.slug,
    title: p.title,
    category: p.category,
    location: p.location,
    founderCountry: p.founderCountry,
    tradingMarkets: p.tradingMarkets,
    investmentStage: p.investmentStage,
    type: p.type,
    currency: p.currency,
    shortSummary: p.shortSummary,
    fullDescription: p.fullDescription,
    founderName: p.founderName,
    founderProfile: p.founderProfile,
    imageUrl: p.imageUrl ?? undefined,
    imageHint: p.imageHint ?? undefined,
    videoUrl: p.videoUrl ?? undefined,
    documents: p.documents,
    fundingRequestAmount: p.fundingRequestAmount,
    fundingTarget: p.fundingTarget,
    minimumFundingThreshold: p.minimumFundingThreshold,
    minimumInvestmentAmount: p.minimumInvestmentAmount,
    maximumInvestmentAmount: p.maximumInvestmentAmount,
    maximumInvestorCap: p.maximumInvestorCap,
    platformSuccessFee: p.platformSuccessFee,
    campaignDurationDays: p.campaignDurationDays,
    founderOwnershipRetained: p.founderOwnershipRetained,
    investorEquityPool: p.investorEquityPool,
    equityOffered: p.equityOffered,
    profitShareOffered: p.profitShareOffered,
    royaltyRepaymentCap: p.royaltyRepaymentCap,
    royaltyTermMonths: p.royaltyTermMonths,
    royaltyPayoutFrequency: p.royaltyPayoutFrequency,
    royaltyPayoutBasis: p.royaltyPayoutBasis,
    royaltyGraceDays: p.royaltyGraceDays,
    royaltyCommencementMonths: p.royaltyCommencementMonths,
    royaltyStatus: p.royaltyStatus,
    royaltyStartAt: p.royaltyStartAt?.toISOString() ?? null,
    royaltyEndAt: p.royaltyEndAt?.toISOString() ?? null,
    useOfFunds: p.useOfFunds,
    revenueForecast: p.revenueForecast,
    expenseForecast: p.expenseForecast,
    profitForecast: p.profitForecast,
    cashFlowForecast: p.cashFlowForecast,
    breakEvenAnalysis: p.breakEvenAnalysis,
    investorReturnSimulation: p.investorReturnSimulation,
    campaignHeadline: p.campaignHeadline,
    campaignShortPitch: p.campaignShortPitch,
    campaignFullPitch: p.campaignFullPitch,
    investorFaq: p.investorFaq,
    campaignRiskNote: p.campaignRiskNote,
    visuals: cleanVisuals(p.visuals),
    founderDeclaration: p.founderDeclaration,
    riskDisclosureAccepted: p.riskDisclosureAccepted,
    termsAccepted: p.termsAccepted,
    aiReadinessScore: p.aiReadinessScore,
    readiness: publicReadiness(p.readiness),
    raisedAmount: p.raisedAmount,
    investorCount: p.investorCount,
    hidden: Boolean(p.hiddenAt),
    reviewNotes: p.reviewNotes ?? undefined,
    endDate: p.endDate?.toISOString() ?? '',
    launchedAt: p.launchedAt?.toISOString(),
    createdAt: p.createdAt.toISOString(),
    updatedAt: p.updatedAt.toISOString(),
  };
}

export async function uniqueSlug(title: string) {
  const base = slugify(title, { lower: true, strict: true }).slice(0, 120) || 'project';
  const db = getDb();
  for (let i = 0; i < 5; i++) {
    const slug = i === 0 ? base : `${base}-${randomBytes(3).toString('hex')}`;
    const taken = await db.select({ id: schema.projects.id }).from(schema.projects).where(eq(schema.projects.slug, slug)).limit(1);
    if (!taken.length) return slug;
  }
  return `${base}-${randomBytes(6).toString('hex')}`;
}

/** Platform fees (also shown on the fee policy page). */
export const SUCCESS_FEE_RATE = 0.05;
export const INVESTOR_FEE_RATE = 0.02;
export const publicTargetFor = (request: number) => Math.round(request) + Math.round(request * SUCCESS_FEE_RATE);
/** The 2% fee in whole dollars, rounded up so small tickets cannot avoid it (cents are rounded first to avoid float noise). */
export const investorFeeFor = (amount: number) => Math.ceil(Math.round(amount * INVESTOR_FEE_RATE * 100) / 100);

/** Raises the public site may list: not withdrawn and not hidden by an admin (combine with a status filter). */
export const listedPublicly = () => and(isNull(schema.projects.withdrawnAt), isNull(schema.projects.hiddenAt))!;
