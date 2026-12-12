import { isFoundersImage, ownFile, videoLinkProblem } from './project-media';
import { BASE_CURRENCY } from '@3jn/shared/currency';
import 'server-only';
import { background as runLater } from './context';
import { z } from 'zod';
import { and, desc, eq, gt, inArray, isNull, lt, or, sql } from 'drizzle-orm';
import { getDb, schema } from './db';
import { runAi, AiNotConfiguredError, ProviderRefusalError } from './ai/gateway';
import { FEATURES } from './ai-gateway';
import { adjustAcu } from './wallet';
import { ApiError, rateLimit } from './http';
import { audit } from './audit';
import { emit, L } from './comms';
import { createProject, updateDraft } from './project-create';
import { fillRaiseVisuals } from './flows/raise-visuals';
import { cleanVisuals } from '@3jn/shared/visuals';
import { publicTargetFor } from './projects';
import { EQUITY_RULES, ROYALTY_RULES, clampCampaignDays, maxInvestmentFor, termsProblem } from '@3jn/shared/deal-terms';
import { runAgent } from './agents/core';
import { riskAssessorAgent } from './agents/defs';
import { payoutSplit } from './lifecycle';
import { fileUrl } from './files';
import { INVESTMENT_STAGES } from '@3jn/shared/project-options';

/**
 * AI Launch Copilot: takes a founder from an idea (or an existing business) to a
 * complete, rule-checked raise ready to submit. It drives the same AI tools the
 * founder can use one by one (Niche Finder, Readiness, Suggest Terms, Financial
 * Projections, Pitch) and charges each step at that tool's credit price, only
 * when the step succeeds. After the founder confirms, the existing AI reviewers
 * assess risk and publish the raise.
 *
 * The founder: describes themselves (2 minutes), picks an idea, reviews and submits.
 * The AI: everything else.
 */

export const STAGES = [
  { key: 'niches', label: 'Find a niche', feature: 'NICHE_FINDER', does: 'Ranks five business opportunities for your location, skills and budget.' },
  { key: 'plan', label: 'Business plan and readiness', feature: 'PROJECT_READINESS', does: 'Writes your business description and scores how ready you are to raise.' },
  { key: 'terms', label: 'Deal terms', feature: 'SUGGEST_TERMS', does: 'Chooses equity or revenue share, the target and terms within the platform rules.' },
  { key: 'projections', label: 'Financial projections', feature: 'FINANCIAL_PROJECTIONS', does: 'Builds a 3-year forecast, break-even and use of funds.' },
  { key: 'pitch', label: 'Campaign pitch', feature: 'PITCH_GENERATION', does: 'Writes the headline, pitch, investor questions and risk statement.' },
  { key: 'assemble', label: 'Assemble your raise', feature: null, does: 'Puts everything into a complete draft raise for you to review.' },
  { key: 'risk', label: 'Risk assessment', feature: null, does: 'Assesses the draft exactly as investors will see it, before you submit.' },
] as const;
type StageKey = (typeof STAGES)[number]['key'];
const ORDER = STAGES.map((s) => s.key) as StageKey[];
const priceOf = (stage: StageKey) => {
  const f = STAGES.find((s) => s.key === stage)?.feature;
  return f ? FEATURES[f].acu : 0;
};

export function copilotPricing(mode: 'idea' | 'existing' = 'idea') {
  const stages = STAGES.filter((s) => mode === 'idea' || s.key !== 'niches').map((s) => ({ key: s.key, label: s.label, does: s.does, credits: priceOf(s.key) }));
  return { stages, total: stages.reduce((n, s) => n + s.credits, 0) };
}

/* -------------------------------------------------------------------------- */
/* What the founder tells us                                                   */
/* -------------------------------------------------------------------------- */

export const NOTES_MAX = 300;

export const intakeSchema = z
  .object({
    /** idea: the AI finds the niche. existing: the founder knows what they want and skips the niche finder. */
    mode: z.enum(['idea', 'existing']),
    country: z.string().trim().min(2, 'Choose a country.').max(80),
    city: z.string().trim().max(80).default(''),
    sector: z.string().trim().min(2, 'Choose a sector.').max(80),
    notes: z.string().trim().max(NOTES_MAX, `Keep it to ${NOTES_MAX} characters.`).default(''),
    amountNeeded: z.coerce.number().int().min(500, 'At least $500.').max(10_000_000),
    founderName: z.string().trim().max(120).default(''),
    preferredDeal: z.enum(['Equity', 'Royalty', 'AI_DECIDES']).default('AI_DECIDES'),
  })
  .refine((i) => i.mode === 'idea' || i.notes.length >= 20, {
    message: 'Describe what you want to build in a sentence or two (at least 20 characters).',
    path: ['notes'],
  });
export type Intake = z.output<typeof intakeSchema>;

/* -------------------------------------------------------------------------- */
/* What each AI step must return                                               */
/* -------------------------------------------------------------------------- */

const NicheOut = z.object({
  niches: z
    .array(
      z.object({
        name: z.string(),
        oneLiner: z.string(),
        sector: z.string(),
        customers: z.string(),
        demand: z.number().min(0).max(10).describe('0-10, higher means stronger local demand'),
        competition: z.number().min(0).max(10).describe('0-10, higher means more crowded'),
        fundability: z.number().min(0).max(100).describe('0-100: how attractive to crowd investors'),
        startupCostLow: z.number().min(0),
        startupCostHigh: z.number().min(0),
        revenueModel: z.string(),
        whyHere: z.string().describe('Why this works in this location, with the reasoning, not invented statistics'),
        risks: z.array(z.string()).max(4),
        firstSteps: z.array(z.string()).max(4).describe('Cheap ways to validate demand before raising'),
        sources: z.array(z.object({ title: z.string(), url: z.string() })).max(12).default([]).describe('Research sources this relies on, copied exactly from the research brief'),
      })
    )
    .min(3)
    .max(5),
  assumptions: z.string(),
});

const PlanOut = z.object({
  title: z.string().describe('Company or project name, short'),
  category: z.string().describe('Sector, e.g. "Agriculture & AgriTech", "Renewable Energy", "Retail & Consumer"'),
  investmentStage: z.enum(INVESTMENT_STAGES),
  shortSummary: z.string().describe('One or two sentences, under 200 characters'),
  problem: z.string(),
  solution: z.string(),
  market: z.string(),
  customers: z.string(),
  businessModel: z.string(),
  competition: z.string(),
  advantage: z.string(),
  operations: z.string(),
  team: z.string(),
  milestones: z.array(z.string()).max(6),
  readiness: z.object({
    competitiveness: z.number().min(0).max(10),
    prospect: z.number().min(0).max(10),
    score: z.number().min(0).max(100),
    gaps: z.array(z.object({ area: z.string(), fix: z.string() })).max(6),
    plan: z.array(z.string()).max(6),
  }),
  sources: z.array(z.object({ title: z.string(), url: z.string() })).max(12).default([]).describe('Research sources this relies on, copied exactly from the research brief'),
});

const TermsOut = z.object({
  dealType: z.enum(['Equity', 'Royalty']),
  reasoning: z.string(),
  fundingRequest: z.number().describe('Amount the business needs, in US dollars, before the 5% platform fee'),
  equityOffered: z.number().describe('Equity only: % of the company offered, at most 49'),
  revenueSharePct: z.number().describe('Royalty only: % of net collected revenue paid to investors, at most 30'),
  repaymentCap: z.number().describe('Royalty only: investors repaid until they receive this multiple, 1.1 to 3'),
  termMonths: z.number().describe('Royalty only: 12 to 120'),
  frequency: z.enum(['MONTHLY', 'QUARTERLY', 'ANNUALLY']),
  minimumInvestment: z.number().describe('Smallest investment in US dollars; keep it low so ordinary people can take part'),
  campaignDays: z.number().describe('30 to 90 (1 to 3 months)'),
  successThresholdPct: z.number().describe('% of the target needed for the raise to go ahead, 50 to 100'),
  alternative: z.string().describe('The other deal type in one sentence, and when it would suit better'),
  sources: z.array(z.object({ title: z.string(), url: z.string() })).max(12).default([]).describe('Research sources this relies on, copied exactly from the research brief'),
});

const ProjectionsOut = z.object({
  years: z.array(z.object({ year: z.number(), revenue: z.number(), expenses: z.number(), profit: z.number() })).min(3).max(3),
  cashFlow: z.string(),
  breakEven: z.string(),
  investorReturns: z.string().describe('What investors could receive under these terms in a base and a downside case; no promises'),
  useOfFunds: z.array(z.object({ item: z.string(), pct: z.number() })).min(2).max(8),
  assumptions: z.array(z.string()).max(8),
  sources: z.array(z.object({ title: z.string(), url: z.string() })).max(12).default([]).describe('Research sources this relies on, copied exactly from the research brief'),
});

const PitchOut = z.object({
  headline: z.string(),
  shortPitch: z.string().describe('60 to 120 words'),
  fullPitch: z.string(),
  faq: z.array(z.object({ q: z.string(), a: z.string() })).min(3).max(8),
  riskNote: z.string(),
  founderProfile: z.string(),
  sources: z.array(z.object({ title: z.string(), url: z.string() })).max(12).default([]).describe('Research sources this relies on, copied exactly from the research brief'),
});

const SYSTEM = `You are part of 3JN Fund's AI Launch Copilot. 3JN Fund is a crowdfunding platform where ordinary people back real businesses by buying shares (equity share) or a share of revenue (royalty / revenue share).
You help a founder build an honest, investor-ready raise. Rules:
- Everything must come from deep research about this founder's country, city and sector: real local prices, costs, competitors (by name), regulations, licences and demand signals, taken from the research brief.
- Generic statements that would fit any business anywhere are not acceptable. If the research found no evidence for something, say so plainly.
- Never invent statistics, sources, customers, traction, awards or credentials. When you estimate, show the basis and stay conservative.
- The founder's own notes are their words: use them to shape everything, but check their claims against the evidence.
- Plain English for ordinary investors. No hype, no guarantees of success or returns.
- Money is in US dollars (USD); give local-currency figures only alongside their USD conversion.`;

/* -------------------------------------------------------------------------- */
/* Turning AI output into a raise that follows the platform's rules            */
/* -------------------------------------------------------------------------- */

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, Number.isFinite(v) ? v : lo));
const round1 = (v: number) => Math.round(v * 10) / 10;
const usd = (n: number) => {
  const a = Math.abs(n);
  const s = a >= 1e6 ? `$${round1(a / 1e6)}m` : a >= 1e3 ? `$${Math.round(a / 1e3)}k` : `$${Math.round(a)}`;
  return n < 0 ? `-${s}` : s;
};

export function normaliseTerms(t: z.output<typeof TermsOut>, intake: Intake) {
  const type = intake.preferredDeal === 'AI_DECIDES' ? t.dealType : intake.preferredDeal;
  // The founder's own figure anchors the raise; the AI may refine it by up to half either way.
  const fundingRequest = Math.round(clamp(t.fundingRequest, intake.amountNeeded * 0.5, intake.amountNeeded * 1.5));
  const out = {
    type,
    reasoning: t.reasoning,
    alternative: t.alternative,
    sources: t.sources ?? [],
    fundingRequest,
    fundingTarget: publicTargetFor(fundingRequest),
    equityOffered: type === 'Equity' ? round1(clamp(t.equityOffered, 1, EQUITY_RULES.investorPoolMaxPct)) : 0,
    revenueSharePct: type === 'Royalty' ? round1(clamp(t.revenueSharePct, 1, ROYALTY_RULES.revenueShareMaxPct)) : 0,
    repaymentCap: round1(clamp(t.repaymentCap, ROYALTY_RULES.repaymentCapMin, ROYALTY_RULES.repaymentCapMax)),
    termMonths: Math.round(clamp(t.termMonths, ROYALTY_RULES.termMonthsMin, ROYALTY_RULES.termMonthsMax)),
    frequency: t.frequency,
    minimumInvestment: Math.round(clamp(t.minimumInvestment, 10, 1000)),
    campaignDays: clampCampaignDays(t.campaignDays),
    successThresholdPct: Math.round(clamp(t.successThresholdPct, 50, 100)),
  };
  const maximumInvestment = maxInvestmentFor({ type, fundingTarget: out.fundingTarget, equityOffered: out.equityOffered, profitShareOffered: out.revenueSharePct });
  const problem = termsProblem({ type, fundingTarget: out.fundingTarget, equityOffered: out.equityOffered, profitShareOffered: out.revenueSharePct, royaltyRepaymentCap: out.repaymentCap, royaltyTermMonths: out.termMonths });
  if (problem) throw new Error(`Terms still break a rule after correction: ${problem}`);
  return { ...out, maximumInvestment: Math.max(out.minimumInvestment, maximumInvestment) };
}

/** Use-of-funds shares rounded to whole percentages that add up to exactly 100. */
export function normaliseUseOfFunds(items: { item: string; pct: number }[]) {
  const clean = items.filter((i) => i.pct > 0 && i.item.trim()).slice(0, 8);
  const total = clean.reduce((s, i) => s + i.pct, 0) || 1;
  const scaled = clean.map((i) => ({ item: i.item.trim().replace(/[:%]/g, ''), pct: Math.max(1, Math.round((i.pct / total) * 100)) }));
  const diff = 100 - scaled.reduce((s, i) => s + i.pct, 0);
  if (scaled.length) scaled.sort((a, b) => b.pct - a.pct)[0].pct += diff;
  return scaled;
}

const IMAGES: [RegExp, string][] = [
  [/wind/i, 'wind'], [/solar|energy|power|electric/i, 'solar'], [/coffee|tea/i, 'coffee'], [/cafe|restaurant|bakery|catering/i, 'cafe'],
  [/grain|mill|flour|maize|rice/i, 'grain'], [/vineyard|wine/i, 'vineyard'], [/grocery|retail|shop|store|e-?commerce/i, 'grocery'],
  [/hous|real estate|property|construction/i, 'housing'], [/logistic|transport|delivery|freight|courier/i, 'logistics'],
  [/salon|beauty|fashion|creative|studio/i, 'salon'], [/fabricat|manufactur|workshop|metal/i, 'fabrication'],
  [/farm|agri|produce|fruit|vegetable|food/i, 'produce'], [/infrastructure|telecom|utility/i, 'powerlines'],
];
const imageFor = (text: string) => `/images/projects/${IMAGES.find(([re]) => re.test(text))?.[1] ?? 'market'}.jpg`;

/** Research sources behind the plan and projections, listed for investors. */
function evidence(...parts: { sources?: { title: string; url: string }[] }[]) {
  const seen = new Set<string>();
  return parts
    .flatMap((p) => p.sources ?? [])
    .filter((s) => !seen.has(s.url) && seen.add(s.url))
    .slice(0, 10)
    .map((s) => `• ${s.title}: ${s.url}`)
    .join('\n');
}

function draftFields(s: typeof schema.copilotSessions.$inferSelect, owner: { name: string; bio?: string | null; country?: string | null }) {
  const intake = s.intake as Intake;
  const plan = s.plan as z.output<typeof PlanOut>;
  const terms = s.terms as ReturnType<typeof normaliseTerms>;
  const proj = s.projections as z.output<typeof ProjectionsOut> & { useOfFundsNormalised: { item: string; pct: number }[] };
  const pitch = s.pitch as z.output<typeof PitchOut>;
  const series = (k: 'revenue' | 'expenses' | 'profit') => proj.years.map((y, i) => `Year ${i + 1}: ${usd(y[k])}`).join(' · ');
  const section = (h: string, t: string) => (t?.trim() ? `${h}\n${t.trim()}` : '');
  return {
    title: plan.title.slice(0, 200),
    category: plan.category.slice(0, 100),
    location: intake.country,
    // The founder may live elsewhere; the business sells where it is based until the founder adds markets.
    founderCountry: owner.country ?? '',
    tradingMarkets: [intake.country].filter(Boolean),
    investmentStage: plan.investmentStage,
    fundingType: terms.type,
    currency: BASE_CURRENCY,
    shortSummary: plan.shortSummary.slice(0, 1000),
    fullDescription: [section('The problem', plan.problem), section('Our solution', plan.solution), section('The market', plan.market), section('Customers', plan.customers), section('Business model', plan.businessModel), section('Competition', plan.competition), section('Why we win', plan.advantage), section('Operations', plan.operations), section('Milestones', plan.milestones.map((m) => `• ${m}`).join('\n')), section('Evidence', evidence(plan, proj))].filter(Boolean).join('\n\n'),
    founderName: intake.founderName || owner.name,
    // The founder's own profile, saved on the account, wins over one the AI wrote.
    founderProfile: (owner.bio ?? '').trim().length >= 50 ? (owner.bio ?? '').trim() : pitch.founderProfile,
    imageUrl: imageFor(`${plan.category} ${plan.title} ${plan.shortSummary}`),
    fundingRequestAmount: terms.fundingRequest,
    minimumFundingThreshold: Math.ceil((terms.fundingTarget * terms.successThresholdPct) / 100),
    minimumInvestmentAmount: terms.minimumInvestment,
    maximumInvestmentAmount: terms.maximumInvestment,
    campaignDurationDays: terms.campaignDays,
    equityOffered: terms.equityOffered,
    profitShareOffered: terms.revenueSharePct,
    royaltyRepaymentCap: terms.repaymentCap,
    royaltyTermMonths: terms.termMonths,
    royaltyPayoutFrequency: terms.frequency,
    royaltyPayoutBasis: 'NET_COLLECTED_REVENUE' as const,
    useOfFunds: proj.useOfFundsNormalised.map((u) => `${u.item} ${u.pct}%`).join(', '),
    revenueForecast: series('revenue'),
    expenseForecast: series('expenses'),
    profitForecast: series('profit'),
    cashFlowForecast: proj.cashFlow,
    breakEvenAnalysis: proj.breakEven,
    investorReturnSimulation: proj.investorReturns,
    campaignHeadline: pitch.headline.slice(0, 500),
    campaignShortPitch: pitch.shortPitch.slice(0, 2000),
    campaignFullPitch: pitch.fullPitch,
    investorFaq: pitch.faq.map((f) => `Q: ${f.q}\nA: ${f.a}`).join('\n\n'),
    campaignRiskNote: pitch.riskNote,
    // The charts, from the figures the steps worked out (the workflow and milestones are drawn from the texts after).
    visuals: copilotVisuals(proj, terms.fundingRequest),
  };
}

/** Use of funds as amounts that add up to the raise, and the 3-year forecast, as numbers for the raise page. */
function copilotVisuals(proj: z.output<typeof ProjectionsOut> & { useOfFundsNormalised: { item: string; pct: number }[] }, amount: number) {
  const parts = proj.useOfFundsNormalised.map((u) => ({ label: u.item.slice(0, 160), amountUsd: Math.round((amount * u.pct) / 100) }));
  if (parts.length) parts[0].amountUsd += amount - parts.reduce((a, p) => a + p.amountUsd, 0);
  return cleanVisuals({
    useOfFunds: parts,
    years: proj.years.map((y, i) => ({ year: i + 1, revenueUsd: y.revenue, costsUsd: y.expenses, profitUsd: y.profit, cashUsd: null })),
  });
}

/* -------------------------------------------------------------------------- */
/* Running the steps                                                           */
/* -------------------------------------------------------------------------- */

type Session = typeof schema.copilotSessions.$inferSelect;

async function save(id: string, patch: Partial<typeof schema.copilotSessions.$inferInsert>) {
  // A step that finished (the stage moved on, or the session stopped running) starts the next one with no cut-offs.
  const reset = patch.stage !== undefined || (patch.status !== undefined && patch.status !== 'RUNNING') ? { stageTries: 0 } : {};
  const [row] = await getDb().update(schema.copilotSessions).set({ ...reset, ...patch, updatedAt: new Date() }).where(eq(schema.copilotSessions.id, id)).returning();
  return row;
}

/** Runs after the response is sent, so users never wait on AI. */
const background = (task: () => Promise<unknown>) => runLater(task, 'copilot');

function prompt(stage: StageKey, s: Session) {
  const intake = s.intake as Intake;
  const about = `Founder: ${intake.founderName || 'not given'}.
Location: ${[intake.city, intake.country].filter(Boolean).join(', ')}. Sector: ${intake.sector}. Capital they want to raise: about $${intake.amountNeeded.toLocaleString('en-US')} (US dollars).
Founder's own notes: ${intake.notes ? `"${intake.notes}"` : 'none'}.`;
  const idea = s.chosenNiche ? `The business (carry this through every step): ${JSON.stringify(s.chosenNiche)}` : '';
  switch (stage) {
    case 'niches':
      return `${about}\nFind the five most fundable, under-served opportunities in the ${intake.sector} sector in ${intake.city || intake.country} that this founder could realistically start with about this much capital, ranked best first. Each must rest on evidence about local demand, named competitors, costs and prices. Prefer businesses with clear cash revenue that ordinary crowd investors can understand.`;
    case 'plan':
      return `${about}\n${idea}\nWrite the business description for the investment page and assess how ready it is to raise, honestly. Readiness: competitiveness and prospect of success 0-10 (0-4 weak, 5-7 fair, 8-10 strong), an overall score 0-100, the main gaps with fixes, and an improvement plan.`;
    case 'terms':
      return `${about}\n${idea}\nBusiness plan: ${JSON.stringify(s.plan)}\nFounder's preference: ${intake.preferredDeal === 'AI_DECIDES' ? 'none, recommend the better fit' : intake.preferredDeal}.
Platform rules: equity raises offer at most 49% so the founder keeps at least 51%; revenue-share raises pay at most 30% of net collected revenue, with a repayment ceiling of 1.1x to 3x and a term of 12 to 120 months. The platform adds a 5% success fee to the target; investors pay 2% on top. Keep the minimum investment low (e.g. $10 to $100).
Revenue share suits businesses with steady cash sales; equity suits businesses aiming to grow in value or be sold. Recommend terms a fair investor would accept.`;
    case 'projections':
      return `${about}\n${idea}\nBusiness plan: ${JSON.stringify(s.plan)}\nTerms: ${JSON.stringify(s.terms)}\nBuild conservative 3-year projections (yearly revenue, expenses, profit), cash flow, break-even, what investors could receive under these terms in a base and a downside case, how the money raised will be used (percentages), and the key assumptions.`;
    case 'pitch':
      return `${about}\n${idea}\nBusiness plan: ${JSON.stringify(s.plan)}\nTerms: ${JSON.stringify(s.terms)}\nProjections: ${JSON.stringify(s.projections)}\nWrite the campaign: headline, short pitch (60-120 words), full pitch, 4-6 investor questions with answers, a frank risk statement, and a founder profile written only from what the founder told us.`;
    default:
      return '';
  }
}

const OUTPUT = { niches: NicheOut, plan: PlanOut, terms: TermsOut, projections: ProjectionsOut, pitch: PitchOut } as const;

/** Every step researches live before answering: what it looks for, and how many searches it may run. */
const RESEARCH: Record<keyof typeof OUTPUT, { maxSearches: number; focus: string }> = {
  niches: { maxSearches: 12, focus: 'unmet demand, gaps, named competitors, start-up costs, prices and margins in this sector and location' },
  plan: { maxSearches: 10, focus: 'market size, customers, named competitors, suppliers, operations, regulation and licences for this exact business here' },
  terms: { maxSearches: 6, focus: 'comparable crowdfunding and small-business raises, valuations and revenue-based finance terms in this sector and country' },
  projections: { maxSearches: 10, focus: 'local prices, volumes, costs, wages, rents, taxes, inflation and exchange rates for this business' },
  pitch: { maxSearches: 5, focus: 'verifiable facts that support or challenge the pitch, and recent local news about this market' },
};

/** Runs one AI step. Returns false when the run must pause (credits, choice or failure). */
async function runStage(s: Session, stage: Exclude<StageKey, 'assemble' | 'risk'>, payer: { id: string; staff: boolean }): Promise<Session | null> {
  const price = payer.staff ? 0 : priceOf(stage);
  const db = getDb();
  const [u] = await db.select({ paid: schema.users.acuPaidBalance, promo: schema.users.acuPromoBalance }).from(schema.users).where(eq(schema.users.id, payer.id));
  if ((u?.paid ?? 0) + (u?.promo ?? 0) < price) {
    await save(s.id, { status: 'NEEDS_CREDITS', creditsNeeded: price });
    await emit('wallet.topup_needed', payer.id, L('Top up to continue your raise', 'Rechargez pour poursuivre votre levée', { es: 'Recargue para continuar su ronda de financiación', pt: 'Carregue saldo para continuar a sua angariação', sw: 'Ongeza salio ili kuendelea na uchangishaji wako', ar: 'اشحن رصيدك لمتابعة حملة جمع التمويل' }), L(`The next step (${STAGES.find((x) => x.key === stage)!.label}) needs ${price} AI credits.`, `L’étape suivante nécessite ${price} crédits IA.`, { es: `El siguiente paso necesita ${price} créditos de IA.`, pt: `O próximo passo precisa de ${price} créditos de IA.`, sw: `Hatua inayofuata inahitaji krediti ${price} za AI.`, ar: `تتطلب الخطوة التالية ${price} من أرصدة الذكاء الاصطناعي.` }), `/dashboard/copilot?session=${s.id}`);
    return null;
  }

  const step = { stage, credits: 0, provider: null as string | null, at: new Date().toISOString() };
  let output: unknown;
  try {
    const r = await runAi({ task: `copilot:${stage}`, system: SYSTEM, user: prompt(stage, s), output: OUTPUT[stage], effort: 'high', research: RESEARCH[stage], userId: payer.id });
    output = r.output;
    step.provider = r.provider;
    if (stage === 'terms') output = normaliseTerms(r.output as z.output<typeof TermsOut>, s.intake as Intake);
    if (stage === 'projections') {
      const p = r.output as z.output<typeof ProjectionsOut>;
      output = { ...p, useOfFundsNormalised: normaliseUseOfFunds(p.useOfFunds) };
    }
  } catch (e) {
    const message = e instanceof AiNotConfiguredError ? 'AI is not set up on this platform yet.' : e instanceof ProviderRefusalError ? 'The AI declined this request. Try changing your description.' : 'The AI could not finish this step. You have not been charged; try again.';
    if (!(e instanceof AiNotConfiguredError)) console.error(`[copilot] ${stage} failed`, e);
    await save(s.id, { status: 'FAILED', error: message, steps: [...s.steps, { ...step, status: 'FAILED', error: message }] });
    return null;
  }

  if (price > 0) {
    try {
      await adjustAcu({ userId: payer.id, amount: -price, type: 'AI_DEBIT', note: `Launch Copilot: ${STAGES.find((x) => x.key === stage)!.label}`, reference: s.id });
    } catch {
      await save(s.id, { status: 'NEEDS_CREDITS', creditsNeeded: price });
      return null;
    }
  }
  const next = ORDER[ORDER.indexOf(stage) + 1];
  return save(s.id, {
    [stage]: stage === 'niches' ? (output as z.output<typeof NicheOut>).niches : output,
    stage: next,
    creditsSpent: s.creditsSpent + price,
    creditsNeeded: 0,
    error: null,
    steps: [...s.steps, { ...step, credits: price, status: 'DONE' }],
  } as Partial<typeof schema.copilotSessions.$inferInsert>);
}

/**
 * A server request may run for at most 5 minutes, and one AI step (live research, then writing) can take most of
 * that. So each request works on the session under a lease and does one step; the next check (the founder's open
 * page, or the scheduled job) takes the lease and does the next. A step cut off by the time limit is started again
 * (its research is kept, so the retry is quicker), and after 3 cut-offs the founder is asked to try again.
 */
const LEASE_MS = 295_000;
const MAX_TRIES = 3;

/** Carries on a running session if no request is working on it. Cheap to call on every check. */
export async function kick(id: string) {
  const now = new Date();
  const [row] = await getDb()
    .update(schema.copilotSessions)
    .set({ leaseUntil: new Date(now.getTime() + LEASE_MS) })
    .where(and(eq(schema.copilotSessions.id, id), eq(schema.copilotSessions.status, 'RUNNING'), or(isNull(schema.copilotSessions.leaseUntil), lt(schema.copilotSessions.leaseUntil, now))))
    .returning({ id: schema.copilotSessions.id });
  if (row) background(() => runChain(id));
  return !!row;
}

/** Sessions left running with nobody working on them (the founder closed the page): the scheduled job carries them on. */
export async function kickAbandoned() {
  const rows = await getDb()
    .select({ id: schema.copilotSessions.id })
    .from(schema.copilotSessions)
    .where(and(eq(schema.copilotSessions.status, 'RUNNING'), or(isNull(schema.copilotSessions.leaseUntil), lt(schema.copilotSessions.leaseUntil, new Date()))))
    .limit(20);
  let n = 0;
  for (const r of rows) if (await kick(r.id)) n++;
  return n;
}

/** Runs steps until the copilot needs the founder (a choice, credits, or review), one AI step per request. */
export async function runChain(sessionId: string) {
  try {
    await runSteps(sessionId);
  } finally {
    await getDb().update(schema.copilotSessions).set({ leaseUntil: null }).where(eq(schema.copilotSessions.id, sessionId)).catch(() => undefined);
  }
}

async function runSteps(sessionId: string) {
  const db = getDb();
  const started = Date.now();
  for (let guard = 0; guard < 10; guard++) {
    const [s] = await db.select().from(schema.copilotSessions).where(eq(schema.copilotSessions.id, sessionId));
    if (!s || s.status !== 'RUNNING') return;
    if (s.stage === 'done') return;
    // One AI step per request: after one has finished here, the next check starts the next step in a fresh request.
    if (guard > 0 && Date.now() - started > 20_000) return;
    if (s.stageTries >= MAX_TRIES) {
      const message = 'This step was cut off by the server time limit several times. Try again; you have not been charged for it.';
      await save(s.id, { status: 'FAILED', error: message, stageTries: 0, steps: [...s.steps, { stage: s.stage, status: 'FAILED', credits: 0, provider: null, at: new Date().toISOString(), error: message }] });
      return;
    }
    await db.update(schema.copilotSessions).set({ stageTries: s.stageTries + 1 }).where(eq(schema.copilotSessions.id, s.id));
    const [owner] = await db.select().from(schema.users).where(eq(schema.users.id, s.ownerId));
    const payer = { id: owner.id, staff: !['INVESTOR', 'PROJECT_OWNER'].includes(owner.role) };

    if (s.stage === 'niches') {
      const done = await runStage(s, 'niches', payer);
      if (done) {
        await save(s.id, { status: 'CHOOSE_NICHE' });
        await emit('copilot.ideas_ready', owner.id, L('Your business ideas are ready', 'Vos idées d’entreprise sont prêtes', { es: 'Sus ideas de negocio están listas', pt: 'As suas ideias de negócio estão prontas', sw: 'Mawazo yako ya biashara yako tayari', ar: 'أفكار مشروعك التجاري جاهزة' }), L('Pick one and the Launch Copilot will build the rest of your raise.', 'Choisissez-en une et le Copilote de lancement construira le reste de votre levée.', { es: 'Elija una y el Copiloto de lanzamiento preparará el resto de su ronda de financiación.', pt: 'Escolha uma e o Copiloto de lançamento vai preparar o resto da sua angariação.', sw: 'Chagua mojawapo na Msaidizi wa Uzinduzi ataandaa sehemu iliyobaki ya uchangishaji wako.', ar: 'اختر واحدة وسيُعدّ Launch Copilot بقية حملة جمع التمويل.' }), `/dashboard/copilot?session=${s.id}`);
      }
      return;
    }
    if (s.stage === 'assemble') {
      const fields: ReturnType<typeof draftFields> = draftFields(s, owner);
      // Each AI step wrote its own texts; make sure every one of them describes the same final offer (amount,
      // equity or revenue share, minimum investment) before the founder and the risk analyst see the raise.
      try {
        const { syncTextsToOffer, SYNC_FIELDS } = await import('./flows/sync-offer');
        const f = fields as Record<string, unknown>;
        const texts = Object.fromEntries(SYNC_FIELDS.map((k) => [k, String(f[k] ?? '')])) as Record<(typeof SYNC_FIELDS)[number], string>;
        const equity = Number(f.equityOffered ?? 0);
        const synced = await syncTextsToOffer(
          {
            dealType: f.fundingType === 'Equity' ? 'equity' : 'revenue share',
            amountNeededUsd: f.fundingRequestAmount,
            publicTargetUsd: publicTargetFor(Number(f.fundingRequestAmount)),
            equityOfferedPct: f.fundingType === 'Equity' ? equity : null,
            founderKeepsPct: f.fundingType === 'Equity' ? 100 - equity : null,
            revenueSharePct: f.fundingType === 'Royalty' ? f.profitShareOffered : null,
            repaymentCap: f.fundingType === 'Royalty' ? f.royaltyRepaymentCap : null,
            termMonths: f.fundingType === 'Royalty' ? f.royaltyTermMonths : null,
            minimumInvestmentUsd: f.minimumInvestmentAmount,
            maximumInvestmentUsd: f.maximumInvestmentAmount,
          },
          texts
        );
        Object.assign(fields, synced);
      } catch (err) {
        console.error('[copilot] could not align texts with the offer', err instanceof Error ? err.message : err);
      }
      let projectId = s.projectId;
      if (projectId) {
        await updateDraft(owner.id, projectId, fields);
      } else {
        const row = await createProject(owner, { ...fields, status: 'DRAFT' });
        projectId = row.id;
        const readiness = (s.plan as z.output<typeof PlanOut>).readiness;
        await db.update(schema.projects).set({ aiReadinessScore: Math.round(readiness.score) }).where(eq(schema.projects.id, projectId));
      }
      await save(s.id, { projectId, stage: 'risk', steps: [...s.steps, { stage: 'assemble', status: 'DONE', credits: 0, provider: null, at: new Date().toISOString() }] });
      // How the business makes money and its milestones, drawn from the finished texts while the risk check runs.
      const drawId = projectId;
      runLater(() => fillRaiseVisuals(drawId), 'raise-visuals');
      continue;
    }
    if (s.stage === 'risk') {
      // The same independent AI risk assessor investors rely on, run on the draft before submission.
      const run = await runAgent(riskAssessorAgent, { trigger: 'manual', subjectId: s.projectId!, requestedBy: owner.id });
      const assessment = run?.output as { level?: string } | null;
      if (!run || !assessment?.level) {
        const message = run?.status === 'SKIPPED' ? 'AI is not set up on this platform yet.' : 'The risk assessment did not finish. Try again; it is free.';
        await save(s.id, { status: 'FAILED', error: message, steps: [...s.steps, { stage: 'risk', status: 'FAILED', credits: 0, provider: run?.provider ?? null, at: new Date().toISOString(), error: message }] });
        return;
      }
      await save(s.id, { risk: { ...assessment, assessedAt: new Date().toISOString() }, stage: 'done', status: 'READY', steps: [...s.steps, { stage: 'risk', status: 'DONE', credits: 0, provider: run.provider, at: new Date().toISOString() }] });
      await emit('copilot.raise_ready', owner.id, L('Your raise is ready to review', 'Votre levée est prête à être relue', { es: 'Su ronda de financiación está lista para revisar', pt: 'A sua angariação está pronta para rever', sw: 'Uchangishaji wako uko tayari kukaguliwa', ar: 'حملة جمع التمويل جاهزة للمراجعة' }), L('The Launch Copilot has prepared your full raise and its risk assessment. Add a picture, review it and submit when you are happy.', 'Le Copilote de lancement a préparé votre levée complète et son évaluation des risques. Ajoutez une image, relisez-la et soumettez-la quand vous êtes prêt.', { es: 'El Copiloto de lanzamiento ha preparado su ronda de financiación completa y su evaluación de riesgos. Añada una imagen, revísela y envíela cuando esté conforme.', pt: 'O Copiloto de lançamento preparou a sua angariação completa e a respetiva avaliação de riscos. Adicione uma imagem, reveja-a e submeta-a quando estiver satisfeito.', sw: 'Msaidizi wa Uzinduzi ameandaa uchangishaji wako kamili pamoja na tathmini ya hatari. Ongeza picha, uikague, kisha uiwasilishe ukiridhika.', ar: 'أعدّ Launch Copilot حملتك الكاملة لجمع التمويل وتقييم مخاطرها. أضف صورة وراجعها ثم أرسلها عندما تكون راضيًا.' }), `/dashboard/copilot?session=${s.id}`);
      await audit({ actorId: owner.id, action: 'copilot.ready', entityType: 'project', entityId: s.projectId, details: { sessionId: s.id, credits: s.creditsSpent, riskLevel: assessment.level } });
      return;
    }
    if (s.stage === 'done') return;
    const done = await runStage(s, s.stage as Exclude<StageKey, 'assemble' | 'niches' | 'risk'>, payer);
    if (!done) return;
  }
}

/* -------------------------------------------------------------------------- */
/* Founder actions                                                             */
/* -------------------------------------------------------------------------- */

async function ownSession(ownerId: string, id: string) {
  const [s] = await getDb().select().from(schema.copilotSessions).where(and(eq(schema.copilotSessions.id, id), eq(schema.copilotSessions.ownerId, ownerId)));
  if (!s) throw new ApiError(404, 'Not found.', 'NOT_FOUND');
  return s;
}

/** Claims the session for a new run. A run stuck for 10 minutes (e.g. a restart) can be resumed. */
async function claim(id: string, patch: Partial<typeof schema.copilotSessions.$inferInsert>) {
  const stale = new Date(Date.now() - 10 * 60_000);
  const [row] = await getDb()
    .update(schema.copilotSessions)
    .set({ ...patch, status: 'RUNNING', error: null, stageTries: 0, leaseUntil: new Date(Date.now() + LEASE_MS), updatedAt: new Date() })
    .where(and(eq(schema.copilotSessions.id, id), or(inArray(schema.copilotSessions.status, ['CHOOSE_NICHE', 'NEEDS_CREDITS', 'READY', 'FAILED']), and(eq(schema.copilotSessions.status, 'RUNNING'), lt(schema.copilotSessions.updatedAt, stale)))))
    .returning();
  if (!row) throw new ApiError(409, 'The copilot is already working on this, or it has been submitted.', 'BUSY');
  background(() => runChain(id));
  return row;
}

export async function startSession(owner: { id: string }, raw: unknown) {
  const intake = intakeSchema.parse(raw);
  const existing = intake.mode === 'existing';
  // Two raises at a time at most: each step is paid for as it finishes, so many running together could outrun the
  // founder's credits.
  const [{ running }] = await getDb()
    .select({ running: sql<number>`count(*)::int` })
    .from(schema.copilotSessions)
    .where(and(eq(schema.copilotSessions.ownerId, owner.id), eq(schema.copilotSessions.status, 'RUNNING'), gt(schema.copilotSessions.leaseUntil, new Date())));
  if (running >= 2) throw new ApiError(429, 'Two raises are already being prepared. Please wait for one to finish.', 'TOO_MANY_RUNNING');
  const [row] = await getDb()
    .insert(schema.copilotSessions)
    .values({
      ownerId: owner.id,
      intake,
      stage: existing ? 'plan' : 'niches',
      status: 'RUNNING',
      leaseUntil: new Date(Date.now() + LEASE_MS),
      chosenNiche: existing ? { name: 'Your idea', description: intake.notes, sector: intake.sector } : null,
    })
    .returning();
  await audit({ actorId: owner.id, action: 'copilot.started', entityType: 'copilot_session', entityId: row.id, details: { mode: intake.mode } });
  background(() => runChain(row.id));
  return row;
}

export async function chooseNiche(ownerId: string, id: string, index: number) {
  const s = await ownSession(ownerId, id);
  const niche = (s.niches ?? [])[index];
  if (s.status !== 'CHOOSE_NICHE' || !niche) throw new ApiError(409, 'There is no idea to choose right now.', 'NOT_CHOOSING');
  return claim(id, { chosenNiche: niche, stage: 'plan', projectId: null });
}

export async function resume(ownerId: string, id: string) {
  const s = await ownSession(ownerId, id);
  if (s.status === 'CHOOSE_NICHE') throw new ApiError(409, 'Pick one of the ideas first.', 'NOT_CHOOSING');
  if (s.status === 'READY' || s.status === 'SUBMITTED') throw new ApiError(409, 'Nothing to continue.', 'NOTHING_TO_DO');
  return claim(id, {});
}

/** Regenerates one step and everything after it (charged again at the same prices). */
export async function redo(ownerId: string, id: string, stage: StageKey) {
  const s = await ownSession(ownerId, id);
  if (s.status === 'SUBMITTED') throw new ApiError(409, 'This raise has been submitted.', 'ALREADY_SUBMITTED');
  if (stage === 'assemble' || (stage === 'risk' && !s.projectId) || (stage === 'niches' && (s.intake as Intake).mode === 'existing')) throw new ApiError(400, 'This step cannot be redone.');
  if (ORDER.indexOf(stage) > ORDER.indexOf(s.stage as StageKey) && s.stage !== 'done') throw new ApiError(409, 'That step has not run yet.');
  // The independent risk assessment is not something to rerun until it says what one hopes.
  if (stage === 'risk') await rateLimit(`copilot-risk-redo:${ownerId}`, 3, 24 * 3600_000);
  return claim(id, { stage, ...(stage === 'niches' ? { chosenNiche: null } : {}) });
}

export const submitSchema = z.object({
  founderDeclaration: z.literal(true, { message: 'Please confirm the founder declaration.' }),
  riskDisclosureAccepted: z.literal(true, { message: 'Please confirm the risk disclosure.' }),
  termsAccepted: z.literal(true, { message: 'Please accept the terms.' }),
  edits: z
    .object({
      title: z.string().trim().min(3).max(200).optional(),
      shortSummary: z.string().trim().min(10).max(1000).optional(),
      campaignHeadline: z.string().trim().max(500).optional(),
      fundingRequestAmount: z.coerce.number().int().min(500).max(10_000_000).optional(),
      equityOffered: z.coerce.number().min(0).max(100).optional(),
      profitShareOffered: z.coerce.number().min(0).max(100).optional(),
      minimumInvestmentAmount: z.coerce.number().int().min(1).optional(),
      /** Where the founder lives and where the business sells (up to 5 countries, or ["Worldwide"]). */
      founderCountry: z.string().trim().max(120).optional(),
      tradingMarkets: z.array(z.string().trim().max(120)).max(20).optional(),
    })
    .default({}),
});

/** The founder's one decision: confirm and submit. The AI reviewers then assess and publish it. */
export async function submitSession(owner: { id: string }, id: string, raw: unknown) {
  const s = await ownSession(owner.id, id);
  if (s.status !== 'READY' || !s.projectId) throw new ApiError(409, 'Your raise is not ready to submit yet.', 'NOT_READY');
  const input = submitSchema.parse(raw);
  const [p] = await getDb().select().from(schema.projects).where(eq(schema.projects.id, s.projectId));
  if (!s.risk) throw new ApiError(409, 'The risk assessment has not finished yet.', 'RISK_REQUIRED');
  if (!(await isFoundersImage(owner.id, p.imageUrl))) {
    throw new ApiError(400, 'Add a picture of your business. It is what investors see in the marketplace.', 'IMAGE_REQUIRED');
  }
  const e = input.edits;
  const fundingRequest = e.fundingRequestAmount ?? p.fundingRequestAmount;
  const target = publicTargetFor(fundingRequest);
  const equity = e.equityOffered ?? p.equityOffered;
  const share = e.profitShareOffered ?? p.profitShareOffered;
  const thresholdPct = p.fundingTarget > 0 ? p.minimumFundingThreshold / p.fundingTarget : 1;
  // If the founder changed the offer, bring the pitch, FAQ and forecasts in line with it (they were written for the
  // AI's terms). A failure here never blocks the submission; the AI reviewers then flag any contradiction.
  let synced: Record<string, string> = {};
  const offerChanged =
    (e.fundingRequestAmount !== undefined && e.fundingRequestAmount !== p.fundingRequestAmount) ||
    (e.equityOffered !== undefined && e.equityOffered !== p.equityOffered) ||
    (e.profitShareOffered !== undefined && e.profitShareOffered !== p.profitShareOffered) ||
    (e.minimumInvestmentAmount !== undefined && e.minimumInvestmentAmount !== p.minimumInvestmentAmount);
  if (offerChanged) {
    try {
      const { syncTextsToOffer, SYNC_FIELDS } = await import('./flows/sync-offer');
      const texts = Object.fromEntries(SYNC_FIELDS.map((f) => [f, String((e as Record<string, unknown>)[f] ?? p[f] ?? '')])) as Record<(typeof SYNC_FIELDS)[number], string>;
      synced = await syncTextsToOffer(
        {
          dealType: p.type === 'Equity' ? 'equity' : 'revenue share',
          amountNeededUsd: fundingRequest,
          publicTargetUsd: target,
          equityOfferedPct: p.type === 'Equity' ? equity : null,
          revenueSharePct: p.type === 'Royalty' ? share : null,
          repaymentCap: p.type === 'Royalty' ? p.royaltyRepaymentCap : null,
          termMonths: p.type === 'Royalty' ? p.royaltyTermMonths : null,
          minimumInvestmentUsd: e.minimumInvestmentAmount ?? p.minimumInvestmentAmount,
          founderKeepsPct: p.type === 'Equity' ? 100 - equity : null,
        },
        texts
      );
    } catch (err) {
      console.error('[copilot] could not align texts with the final offer', err instanceof Error ? err.message : err);
    }
  }
  const row = await updateDraft(owner.id, s.projectId, {
    ...synced,
    ...e,
    equityOffered: equity,
    profitShareOffered: share,
    minimumFundingThreshold: Math.ceil(target * thresholdPct),
    maximumInvestmentAmount: Math.max(e.minimumInvestmentAmount ?? p.minimumInvestmentAmount, maxInvestmentFor({ type: p.type, fundingTarget: target, equityOffered: equity, profitShareOffered: share })),
    founderDeclaration: true,
    riskDisclosureAccepted: true,
    termsAccepted: true,
    submit: true,
  });
  await save(s.id, { status: 'SUBMITTED' });
  return row;
}

/* -------------------------------------------------------------------------- */
/* Picture and video                                                           */
/* -------------------------------------------------------------------------- */

export const mediaSchema = z.object({
  imageFileId: z.string().uuid().optional(),
  videoFileId: z.string().uuid().optional(),
  videoUrl: z.string().trim().max(500).optional(),
  removeVideo: z.boolean().optional(),
});

/** The founder adds the marketplace picture and, if they have one, a video. */
export async function setMedia(ownerId: string, id: string, raw: unknown) {
  const s = await ownSession(ownerId, id);
  if (s.status !== 'READY' || !s.projectId) throw new ApiError(409, 'Add media once your raise is ready to review.', 'NOT_READY');
  const m = mediaSchema.parse(raw);
  const patch: { imageUrl?: string; videoUrl?: string } = {};
  if (m.imageFileId) {
    if (!(await ownFile(ownerId, m.imageFileId, 'project_image'))) throw new ApiError(400, 'That picture was not found. Please upload it again.', 'INVALID_FILE');
    patch.imageUrl = fileUrl(m.imageFileId);
  }
  if (m.videoFileId) {
    if (!(await ownFile(ownerId, m.videoFileId, 'project_video'))) throw new ApiError(400, 'That video was not found. Please upload it again.', 'INVALID_FILE');
    patch.videoUrl = fileUrl(m.videoFileId);
  } else if (m.videoUrl) {
    const problem = videoLinkProblem(m.videoUrl);
    if (problem) throw new ApiError(400, problem, 'INVALID_VIDEO_LINK');
    patch.videoUrl = m.videoUrl;
  } else if (m.removeVideo) {
    patch.videoUrl = '';
  }
  await updateDraft(ownerId, s.projectId, patch);
  return s;
}

/** What the founder sees: the session, prices, and the raise's live status. */
export async function sessionView(s: Session) {
  const intake = s.intake as Intake;
  let project: { id: string; slug: string; status: string; title: string; type: string; imageUrl: string | null; videoUrl: string | null; hasOwnImage: boolean; location: string; founderCountry: string; tradingMarkets: string[] } | null = null;
  let funding = null;
  if (s.projectId) {
    const [p] = await getDb().select().from(schema.projects).where(eq(schema.projects.id, s.projectId));
    if (p) {
      project = { id: p.id, slug: p.slug, status: p.status, title: p.title, type: p.type, imageUrl: p.imageUrl, videoUrl: p.videoUrl, hasOwnImage: await isFoundersImage(s.ownerId, p.imageUrl), location: p.location, founderCountry: p.founderCountry, tradingMarkets: p.tradingMarkets };
      // Everything about the money, worked out by the same rules that will apply to the live raise.
      funding = {
        currency: p.currency,
        amountNeeded: p.fundingRequestAmount,
        successFee: p.fundingTarget - p.fundingRequestAmount,
        totalTarget: p.fundingTarget,
        minimumToSucceed: p.minimumFundingThreshold,
        youReceiveIfFullyFunded: payoutSplit(p.fundingTarget).net,
        youReceiveAtMinimum: payoutSplit(p.minimumFundingThreshold).net,
        minimumInvestment: p.minimumInvestmentAmount,
        maximumPerInvestor: p.maximumInvestmentAmount,
        investorFeePct: 2,
        campaignDays: p.campaignDurationDays,
        equityOffered: p.equityOffered,
        founderKeeps: p.type === 'Equity' ? 100 - p.equityOffered : 100,
        revenueSharePct: p.profitShareOffered,
        repaymentCap: p.royaltyRepaymentCap,
        termMonths: p.royaltyTermMonths,
        frequency: p.royaltyPayoutFrequency,
      };
    }
  }
  return {
    id: s.id,
    status: s.status,
    stage: s.stage,
    intake,
    niches: s.niches,
    chosenNiche: s.chosenNiche,
    plan: s.plan,
    terms: s.terms,
    projections: s.projections,
    pitch: s.pitch,
    risk: s.risk,
    funding,
    steps: s.steps,
    creditsSpent: s.creditsSpent,
    creditsNeeded: s.creditsNeeded,
    error: s.error,
    project,
    pricing: copilotPricing(intake.mode),
    createdAt: s.createdAt.toISOString(),
    updatedAt: s.updatedAt.toISOString(),
  };
}

export async function listSessions(ownerId: string) {
  return getDb().select().from(schema.copilotSessions).where(eq(schema.copilotSessions.ownerId, ownerId)).orderBy(desc(schema.copilotSessions.createdAt)).limit(10);
}

export { ownSession };
