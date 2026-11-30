import { z } from 'zod';
import { and, asc, desc, eq, ilike, inArray, or, sql, type SQL } from 'drizzle-orm';
import { getDb, schema } from '@/server/db';
import { route, json, readJson, rateLimit, ApiError } from '@/server/http';
import { requireRole } from '@/server/auth';
import { toPublicProject, uniqueSlug, publicTargetFor, SUCCESS_FEE_RATE } from '@/server/projects';
import { audit } from '@/server/audit';
import { SECTOR_FILTERS } from '@/lib/project-options';

export const dynamic = 'force-dynamic';

const PUBLIC_STATUSES = ['LIVE', 'FUNDED'] as const;

const listQuery = z.object({
  q: z.string().trim().max(100).optional(),
  sector: z.string().max(40).optional(),
  stage: z.string().max(80).optional(),
  type: z.enum(['Equity', 'Royalty', 'Hybrid']).optional(),
  country: z.string().max(120).optional(),
  status: z.enum(['LIVE', 'FUNDED', 'all']).optional(),
  sort: z.enum(['newest', 'most_funded', 'closing_soon', 'target_high', 'target_low']).default('newest'),
  limit: z.coerce.number().int().min(1).max(100).default(60),
});

/** Public marketplace: live and funded projects, filterable. Returns an array. */
export const GET = route(async (req) => {
  const params = Object.fromEntries(new URL(req.url).searchParams);
  const f = listQuery.parse(params);
  const p = schema.projects;

  const where: SQL[] = [
    f.status === 'LIVE' || f.status === 'FUNDED' ? eq(p.status, f.status) : inArray(p.status, [...PUBLIC_STATUSES]),
  ];
  if (f.type) where.push(eq(p.type, f.type));
  if (f.stage) where.push(eq(p.investmentStage, f.stage));
  if (f.country) where.push(eq(p.location, f.country));
  if (f.q) {
    const like = `%${f.q.replace(/[%_]/g, '\\$&')}%`;
    where.push(or(ilike(p.title, like), ilike(p.shortSummary, like), ilike(p.category, like))!);
  }
  if (f.sector) {
    const sector = SECTOR_FILTERS.find((s) => s.value === f.sector);
    if (sector) where.push(or(...sector.match.map((m) => ilike(p.category, `%${m}%`)))!);
  }

  const order = {
    newest: [desc(p.launchedAt), desc(p.createdAt)],
    most_funded: [desc(sql`${p.raisedAmount}::float / greatest(${p.fundingTarget}, 1)`)],
    closing_soon: [asc(p.endDate)],
    target_high: [desc(p.fundingTarget)],
    target_low: [asc(p.fundingTarget)],
  }[f.sort];

  const rows = await getDb()
    .select({ project: p, ownerName: schema.users.name })
    .from(p)
    .innerJoin(schema.users, eq(p.ownerId, schema.users.id))
    .where(and(...where))
    .orderBy(...order)
    .limit(f.limit);

  return json(rows.map((r) => toPublicProject(r.project, r.ownerName)), {
    headers: { 'Cache-Control': 'public, max-age=30, stale-while-revalidate=120' },
  });
});

const num = (max = 1e12) => z.coerce.number().min(0).max(max);
const text = (max = 20_000) => z.string().max(max);

const createBody = z.object({
  title: z.string().trim().min(3, 'Give your project a title.').max(200),
  category: text(100).default(''),
  location: text(120).default(''),
  investmentStage: text(80).default(''),
  type: z.enum(['Equity', 'Royalty', 'Hybrid']).optional(),
  fundingType: z.enum(['Equity', 'Royalty', 'Hybrid']).optional(),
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

  if (submit) {
    if (!input.founderDeclaration || !input.riskDisclosureAccepted || !input.termsAccepted) {
      throw new ApiError(400, 'Please confirm the founder declaration, risk disclosure and terms before submitting.', 'DECLARATIONS_REQUIRED');
    }
    if (input.fundingRequestAmount <= 0) throw new ApiError(400, 'Enter how much you want to raise.');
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
      type: input.type ?? input.fundingType ?? 'Equity',
      currency: input.currency,
      shortSummary: input.shortSummary,
      fullDescription: input.fullDescription,
      founderName: input.founderName || owner.name,
      founderProfile: input.founderProfile,
      imageUrl: input.imageUrl || null,
      videoUrl: input.videoUrl || null,
      documents: input.documents,
      fundingRequestAmount: Math.round(input.fundingRequestAmount),
      fundingTarget: publicTargetFor(input.fundingRequestAmount),
      platformSuccessFee: SUCCESS_FEE_RATE * 100,
      minimumFundingThreshold: Math.round(input.minimumFundingThreshold),
      minimumInvestmentAmount: Math.round(input.minimumInvestmentAmount),
      maximumInvestmentAmount: Math.round(input.maximumInvestmentAmount),
      maximumInvestorCap: Math.round(input.maximumInvestorCap),
      campaignDurationDays: input.campaignDurationDays,
      founderOwnershipRetained: input.founderOwnershipRetained,
      investorEquityPool: input.investorEquityPool,
      equityOffered: input.equityOffered,
      profitShareOffered: input.profitShareOffered,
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
  return json(toPublicProject(row, owner.name), 201);
});
