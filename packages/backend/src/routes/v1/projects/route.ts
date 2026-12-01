import { z } from 'zod';
import { EQUITY_RULES, termsProblem } from '@3jn/shared/deal-terms';
import { getDb, schema } from '@3jn/backend/db';
import { route, json, readJson, rateLimit, ApiError } from '@3jn/backend/http';
import { requireRole } from '@3jn/backend/auth';
import { toPublicProject, uniqueSlug, publicTargetFor, SUCCESS_FEE_RATE } from '@3jn/backend/projects';
import { audit } from '@3jn/backend/audit';
import { onProjectSubmitted } from '@3jn/backend/agents/triggers';
import { listProjects } from '@3jn/backend/marketplace';

export const dynamic = 'force-dynamic';

/** Public marketplace: live and funded projects, filterable. Returns an array. */
export const GET = route(async (req) => {
  const projects = await listProjects(Object.fromEntries(new URL(req.url).searchParams));
  return json(projects, { headers: { 'Cache-Control': 'public, max-age=30, stale-while-revalidate=120' } });
});

const num = (max = 1e12) => z.coerce.number().min(0).max(max);
const text = (max = 20_000) => z.string().max(max);

const createBody = z.object({
  title: z.string().trim().min(3, 'Give your project a title.').max(200),
  category: text(100).default(''),
  location: text(120).default(''),
  investmentStage: text(80).default(''),
  type: z.enum(['Equity', 'Royalty']).optional(),
  fundingType: z.enum(['Equity', 'Royalty']).optional(),
  currency: z.string().length(3).toUpperCase().default('GBP'),
  shortSummary: text(1000).default(''),
  fullDescription: text().default(''),
  founderName: text(200).default(''),
  founderProfile: text(5000).default(''),
  imageUrl: text(2000).optional(),
  videoUrl: text(2000).optional(),
  documents: z.array(z.object({ name: text(200), url: text(2000) })).max(20).default([]),
  fundingRequestAmount: num().default(0),
  minimumFundingThreshold: num().default(0),
  minimumInvestmentAmount: num().default(0),
  maximumInvestmentAmount: num().default(0),
  maximumInvestorCap: num(1e7).default(0),
  campaignDurationDays: z.coerce.number().int().min(7).max(365).default(60),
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

/** Project owners create a project (draft, or submitted for review). */
export const POST = route(async (req) => {
  const owner = await requireRole('PROJECT_OWNER', 'ADMIN');
  rateLimit(`project-create:${owner.id}`, 20, 60 * 60_000);
  const input = await readJson(req, createBody.passthrough());
  const submit = input.status !== 'DRAFT';
  const type = input.type ?? input.fundingType ?? 'Equity';
  const fundingTarget = publicTargetFor(input.fundingRequestAmount);
  // Equity: the founder keeps control. Offers above the investor pool limit are never stored, even in drafts.
  const equityOffered = type === 'Equity' ? Math.min(input.equityOffered, EQUITY_RULES.investorPoolMaxPct) : 0;
  const terms = { ...input, type, fundingTarget, equityOffered };

  if (submit) {
    if (!input.founderDeclaration || !input.riskDisclosureAccepted || !input.termsAccepted) {
      throw new ApiError(400, 'Please confirm the founder declaration, risk disclosure and terms before submitting.', 'DECLARATIONS_REQUIRED');
    }
    if (input.fundingRequestAmount <= 0) throw new ApiError(400, 'Enter how much you want to raise.');
    if (input.minimumFundingThreshold > fundingTarget) {
      throw new ApiError(400, 'The amount needed for the raise to succeed cannot be more than the target.', 'INVALID_THRESHOLD');
    }
    const problem = termsProblem({ ...terms, equityOffered: input.equityOffered });
    if (problem) throw new ApiError(400, problem, 'INVALID_TERMS');
    if (input.maximumInvestmentAmount && input.minimumInvestmentAmount > input.maximumInvestmentAmount) {
      throw new ApiError(400, 'The minimum investment cannot be larger than the maximum.');
    }
  }

  const [row] = await getDb()
    .insert(schema.projects)
    .values({
      ownerId: owner.id,
      status: submit ? 'PENDING_REVIEW' : 'DRAFT',
      slug: await uniqueSlug(input.title),
      title: input.title,
      category: input.category,
      location: input.location,
      investmentStage: input.investmentStage,
      type,
      currency: input.currency,
      shortSummary: input.shortSummary,
      fullDescription: input.fullDescription,
      founderName: input.founderName || owner.name,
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
      founderDeclaration: input.founderDeclaration,
      riskDisclosureAccepted: input.riskDisclosureAccepted,
      termsAccepted: input.termsAccepted,
      submittedAt: submit ? new Date() : null,
    })
    .returning();

  await audit({ actorId: owner.id, action: submit ? 'project.submitted' : 'project.created', entityType: 'project', entityId: row.id });
  if (submit) onProjectSubmitted(row.id);
  return json(toPublicProject(row, owner.name), 201);
});
