import { BASE_CURRENCY } from '@3jn/shared/currency';
import { assertEmailConfirmed } from './email-verify';
import 'server-only';
import { z } from 'zod';
import { cleanVisuals } from '@3jn/shared/visuals';
import { and, desc, eq } from 'drizzle-orm';
import { CAMPAIGN_RULES, EQUITY_RULES, clampCampaignDays, termsProblem } from '@3jn/shared/deal-terms';
import { MAX_MARKETS, normaliseMarkets, tooManyMarkets } from '@3jn/shared/markets';
import { getDb, schema } from './db';
import { ApiError } from './http';
import { uniqueSlug, publicTargetFor, SUCCESS_FEE_RATE } from './projects';
import { audit } from './audit';
import { onProjectSubmitted } from './agents/triggers';
import { requestStandardFounderDocs } from './documents';

/**
 * Creating and submitting a raise. Used by the founder's form (POST /api/v1/projects)
 * and by the AI Launch Copilot, so both follow exactly the same rules.
 */
const num = (max = 1e12) => z.coerce.number().min(0).max(max);
const text = (max = 20_000) => z.string().max(max);

export const projectInput = z.object({
  title: z.string().trim().min(3, 'Give your project a title.').max(200),
  category: text(100).default(''),
  location: text(120).default(''),
  /** Where the founder lives; may differ from where the business is based. */
  founderCountry: text(120).default(''),
  /** Where the business sells: up to 5 countries, or ["Worldwide"]. */
  tradingMarkets: z
    .array(text(120))
    .max(20)
    .default([])
    .refine((l) => !tooManyMarkets(l), `Choose up to ${MAX_MARKETS} countries where the business sells, or worldwide.`),
  investmentStage: text(80).default(''),
  type: z.enum(['Equity', 'Royalty']).optional(),
  fundingType: z.enum(['Equity', 'Royalty']).optional(),
  // Every raise is in US dollars.
  currency: z.string().length(3).toUpperCase().default(BASE_CURRENCY).refine((c) => c === BASE_CURRENCY, 'All raises are in US dollars (USD).'),
  shortSummary: text(1000).default(''),
  fullDescription: text().default(''),
  founderName: text(200).default(''),
  founderProfile: text(5000).default(''),
  imageUrl: text(2000).optional(),
  videoUrl: text(2000).optional(),
  documents: z.array(z.object({ name: text(200), url: text(2000) })).max(20).default([]),
  /** Numbers behind the charts and workflows on the raise page; malformed data is dropped, never fatal. */
  visuals: z.unknown().optional().transform((v) => cleanVisuals(v)),
  fundingRequestAmount: num().default(0),
  minimumFundingThreshold: num().default(0),
  minimumInvestmentAmount: num().default(0),
  maximumInvestmentAmount: num().default(0),
  maximumInvestorCap: num(1e7).default(0),
  campaignDurationDays: z.coerce
    .number()
    .int()
    .min(CAMPAIGN_RULES.minDays, 'A raise must stay open for at least 1 month (30 days).')
    .max(CAMPAIGN_RULES.maxDays, 'A raise can stay open for at most 3 months (90 days).')
    .default(CAMPAIGN_RULES.defaultDays),
  founderOwnershipRetained: num(100).default(0),
  investorEquityPool: num(100).default(0),
  equityOffered: num(100).default(0),
  profitShareOffered: num(100).default(0),
  royaltyRepaymentCap: z.coerce.number().min(0).max(10).default(1.5),
  royaltyTermMonths: z.coerce.number().int().min(0).max(600).default(60),
  royaltyPayoutFrequency: z.enum(['MONTHLY', 'QUARTERLY', 'ANNUALLY']).default('QUARTERLY'),
  royaltyPayoutBasis: z.enum(['NET_COLLECTED_REVENUE', 'ADJUSTED_PROJECT_PROFIT']).default('NET_COLLECTED_REVENUE'),
  royaltyGraceDays: z.coerce.number().int().min(7).max(90).default(30),
  royaltyCommencementMonths: z.coerce.number().int().min(0).max(24).default(0),
  useOfFunds: text().default(''),
  revenueForecast: text().default(''),
  expenseForecast: text().default(''),
  profitForecast: text().default(''),
  cashFlowForecast: text().default(''),
  breakEvenAnalysis: text().default(''),
  investorReturnSimulation: text().default(''),
  campaignHeadline: text(500).default(''),
  campaignShortPitch: text(2000).default(''),
  campaignFullPitch: text().default(''),
  investorFaq: text().default(''),
  campaignRiskNote: text().default(''),
  founderDeclaration: z.boolean().default(false),
  riskDisclosureAccepted: z.boolean().default(false),
  termsAccepted: z.boolean().default(false),
  /** DRAFT saves privately; PENDING_REVIEW submits to the review team. */
  status: z.enum(['DRAFT', 'PENDING_REVIEW', 'SUBMITTED']).default('DRAFT'),
});

export type ProjectInput = z.output<typeof projectInput>;

type Owner = { id: string; name: string };

/** Throws a clear error if the raise cannot be submitted as it stands. */
export function assertSubmittable(input: ProjectInput) {
  const type = input.type ?? input.fundingType ?? 'Equity';
  const fundingTarget = publicTargetFor(input.fundingRequestAmount);
  if (!input.founderDeclaration || !input.riskDisclosureAccepted || !input.termsAccepted) {
    throw new ApiError(400, 'Please confirm the founder declaration, risk disclosure and terms before submitting.', 'DECLARATIONS_REQUIRED');
  }
  if (input.fundingRequestAmount <= 0) throw new ApiError(400, 'Enter how much you want to raise.');
  if (input.minimumFundingThreshold > fundingTarget) {
    throw new ApiError(400, 'The amount needed for the raise to succeed cannot be more than the target.', 'INVALID_THRESHOLD');
  }
  const problem = termsProblem({ ...input, type, fundingTarget });
  if (problem) throw new ApiError(400, problem, 'INVALID_TERMS');
  if (input.maximumInvestmentAmount && input.minimumInvestmentAmount > input.maximumInvestmentAmount) {
    throw new ApiError(400, 'The minimum investment cannot be larger than the maximum.');
  }
}

/** Database values for a raise, with the platform's rules applied (target includes the 5% fee; equity capped at 49%). */
export function projectValues(input: ProjectInput) {
  const type = input.type ?? input.fundingType ?? 'Equity';
  const fundingTarget = publicTargetFor(input.fundingRequestAmount);
  // Equity: the founder keeps control. Offers above the investor pool limit are never stored, even in drafts.
  const equityOffered = type === 'Equity' ? Math.min(input.equityOffered, EQUITY_RULES.investorPoolMaxPct) : 0;
  return {
    title: input.title,
    category: input.category,
    location: input.location,
    founderCountry: input.founderCountry ?? '',
    tradingMarkets: normaliseMarkets(input.tradingMarkets),
    investmentStage: input.investmentStage,
    type,
    currency: input.currency,
    shortSummary: input.shortSummary,
    fullDescription: input.fullDescription,
    founderName: input.founderName,
    founderProfile: input.founderProfile,
    imageUrl: input.imageUrl || null,
    videoUrl: input.videoUrl || null,
    documents: input.documents,
    fundingRequestAmount: Math.round(input.fundingRequestAmount),
    fundingTarget,
    platformSuccessFee: SUCCESS_FEE_RATE * 100,
    minimumFundingThreshold: Math.round(input.minimumFundingThreshold),
    minimumInvestmentAmount: Math.round(input.minimumInvestmentAmount),
    maximumInvestmentAmount: Math.round(input.maximumInvestmentAmount),
    maximumInvestorCap: Math.round(input.maximumInvestorCap),
    campaignDurationDays: input.campaignDurationDays,
    founderOwnershipRetained: type === 'Equity' ? 100 - equityOffered : 100,
    investorEquityPool: equityOffered,
    equityOffered,
    profitShareOffered: type === 'Royalty' ? input.profitShareOffered : 0,
    royaltyRepaymentCap: input.royaltyRepaymentCap,
    royaltyTermMonths: input.royaltyTermMonths,
    royaltyPayoutFrequency: input.royaltyPayoutFrequency,
    royaltyPayoutBasis: input.royaltyPayoutBasis,
    royaltyGraceDays: input.royaltyGraceDays,
    royaltyCommencementMonths: input.royaltyCommencementMonths,
    useOfFunds: input.useOfFunds,
    revenueForecast: input.revenueForecast,
    expenseForecast: input.expenseForecast,
    profitForecast: input.profitForecast,
    cashFlowForecast: input.cashFlowForecast,
    breakEvenAnalysis: input.breakEvenAnalysis,
    investorReturnSimulation: input.investorReturnSimulation,
    campaignHeadline: input.campaignHeadline,
    campaignShortPitch: input.campaignShortPitch,
    campaignFullPitch: input.campaignFullPitch,
    investorFaq: input.investorFaq,
    campaignRiskNote: input.campaignRiskNote,
    visuals: input.visuals,
    founderDeclaration: input.founderDeclaration,
    riskDisclosureAccepted: input.riskDisclosureAccepted,
    termsAccepted: input.termsAccepted,
  };
}

/** Creates a raise as a private draft, or submits it for review straight away. */
export async function createProject(owner: Owner, raw: unknown) {
  const input = projectInput.parse(raw);
  const submit = input.status !== 'DRAFT';
  if (submit) assertSubmittable(input);
  if (submit) await assertEmailConfirmed(owner.id, 'submit');
  const values = projectValues(input);
  const [row] = await getDb()
    .insert(schema.projects)
    .values({
      ...values,
      ownerId: owner.id,
      status: submit ? 'PENDING_REVIEW' : 'DRAFT',
      slug: await uniqueSlug(input.title),
      founderName: input.founderName || owner.name,
      submittedAt: submit ? new Date() : null,
    })
    .returning();
  await audit({ actorId: owner.id, action: submit ? 'project.submitted' : 'project.created', entityType: 'project', entityId: row.id });
  if (submit) {
    await requestStandardFounderDocs(row.id);
    onProjectSubmitted(row.id);
  }
  return row;
}

/** The parts of a raise that investors and the AI reviewers judge (everything but the declarations). */
export function contentOf(v: ReturnType<typeof projectValues> | typeof schema.projects.$inferSelect) {
  // The picture and video are not part of what the AI assesses: changing them keeps the assessment valid.
  const { founderDeclaration: _a, riskDisclosureAccepted: _b, termsAccepted: _c, imageUrl: _i, videoUrl: _v, ...rest } = projectValues(projectInput.parse({ ...v, fundingType: (v as { type?: string }).type, imageUrl: v.imageUrl ?? undefined, videoUrl: v.videoUrl ?? undefined, status: 'DRAFT' }));
  return JSON.stringify(rest);
}

/**
 * Updates a founder's draft (only drafts and raises sent back for changes) and,
 * when asked, submits it for review. The AI reviewers then take it from there.
 */
export async function updateDraft(ownerId: string, projectId: string, patch: Partial<ProjectInput> & { submit?: boolean }) {
  const db = getDb();
  const [current] = await db.select().from(schema.projects).where(and(eq(schema.projects.id, projectId), eq(schema.projects.ownerId, ownerId)));
  if (!current) throw new ApiError(404, 'Draft not found.', 'NOT_FOUND');
  if (!['DRAFT', 'REVISION_REQUESTED'].includes(current.status)) throw new ApiError(409, 'This raise has already been submitted.', 'ALREADY_SUBMITTED');
  const merged = projectInput.parse({
    ...current,
    // Drafts saved before the 1-3 month rule are brought within it.
    campaignDurationDays: clampCampaignDays(current.campaignDurationDays),
    fundingType: current.type,
    imageUrl: current.imageUrl ?? undefined,
    videoUrl: current.videoUrl ?? undefined,
    ...Object.fromEntries(Object.entries(patch).filter(([, v]) => v !== undefined)),
    status: patch.submit ? 'PENDING_REVIEW' : 'DRAFT',
  });
  if (patch.submit) assertSubmittable(merged);
  if (patch.submit) await assertEmailConfirmed(ownerId, 'submit');
  // A raise assessed for risk just before submission (Start a raise does this automatically) is not
  // assessed again on submission, as long as nothing was changed since the assessment.
  let riskDone = false;
  if (patch.submit) {
    const [latest] = await db
      .select({ at: schema.riskAssessments.createdAt })
      .from(schema.riskAssessments)
      .where(eq(schema.riskAssessments.projectId, projectId))
      .orderBy(desc(schema.riskAssessments.createdAt))
      .limit(1);
    riskDone = !!latest && latest.at >= current.updatedAt && contentOf(current) === contentOf(projectValues(merged));
  }
  // Figures edited by hand while the charts stayed as they were: the old charts would contradict the texts, so they
  // are redrawn from the new texts (the costing of the whole business stays).
  const values = projectValues(merged);
  const FIGURES = ['useOfFunds', 'revenueForecast', 'expenseForecast', 'profitForecast', 'cashFlowForecast', 'breakEvenAnalysis', 'fullDescription', 'fundingRequestAmount'] as const;
  const figuresChanged = FIGURES.some((k) => String(current[k] ?? '') !== String((values as Record<string, unknown>)[k] ?? ''));
  const chartsKept = JSON.stringify(cleanVisuals(values.visuals)) === JSON.stringify(cleanVisuals(current.visuals));
  if (figuresChanged && chartsKept && current.visuals) values.visuals = cleanVisuals({ scope: cleanVisuals(current.visuals)?.scope ?? null });
  const [row] = await db
    .update(schema.projects)
    .set({ ...values, status: patch.submit ? 'PENDING_REVIEW' : current.status, submittedAt: patch.submit ? new Date() : current.submittedAt, updatedAt: new Date() })
    .where(eq(schema.projects.id, projectId))
    .returning();
  if (patch.submit) {
    await audit({ actorId: ownerId, action: 'project.submitted', entityType: 'project', entityId: row.id });
    await requestStandardFounderDocs(row.id);
    onProjectSubmitted(row.id, { riskDone });
  }
  return row;
}
