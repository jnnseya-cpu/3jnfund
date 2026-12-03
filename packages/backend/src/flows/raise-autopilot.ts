import 'server-only';
import { z } from 'zod';
import { prepareResearch, runAi } from '../ai/gateway';
import { CAMPAIGN_RULES, EQUITY_RULES, ROYALTY_RULES, clampCampaignDays, maxInvestmentFor, termsProblem } from '@3jn/shared/deal-terms';
import { parseStatedTerms } from '@3jn/shared/parse-figures';

/**
 * Raise autopilot: once a founder has written the basics of their business (step 1 of "Start a raise"),
 * the AI drafts every remaining step (funding, offer terms, financials, pitch) for them to review.
 * Declarations and submission stay with the founder. All terms are corrected to the platform rules.
 */
export const RaiseAutopilotInput = z.object({
  title: z.string().trim().min(3).max(200),
  category: z.string().trim().min(2).max(120),
  location: z.string().trim().min(2).max(120),
  shortSummary: z.string().trim().min(20).max(300),
  /** Where the founder lives, and where the business sells (up to 5 countries or "Worldwide"). */
  founderCountry: z.string().trim().max(120).optional(),
  tradingMarkets: z.array(z.string().trim().max(120)).max(20).optional(),
  founderName: z.string().trim().max(200).optional(),
  founderProfile: z.string().trim().max(2000).optional(),
  /** What the founder already chose, if anything; the AI picks otherwise. */
  fundingType: z.enum(['Equity', 'Royalty']).optional(),
  /** Amount needed in USD, if the founder already wrote it. */
  fundingRequestAmount: z.number().positive().max(100_000_000).optional(),
  /** The stake (equity) or revenue share (royalty) the founder already chose, if any. */
  equityOffered: z.number().positive().max(100).optional(),
  profitShareOffered: z.number().positive().max(100).optional(),
});
export type RaiseAutopilotInput = z.infer<typeof RaiseAutopilotInput>;

const Draft = z.object({
  fullDescription: z.string().describe('What the business does, for whom, how it makes money and what it has achieved so far. 150-300 words.'),
  fundingType: z.enum(['Equity', 'Royalty']).describe('Equity (investors buy shares) or Royalty (investors get a share of revenue until repaid a multiple).'),
  fundingRequestAmount: z.number().describe('Amount the business needs, in US dollars, realistic for its stage and plan.'),
  minimumInvestmentAmount: z.number().describe('Smallest investment in US dollars; keep it low (often 50-100) so small investors can join.'),
  successThresholdPct: z.number().describe('Percentage of the target the raise must reach to succeed (50-100).'),
  campaignDurationDays: z.number().describe(`How long the raise stays open: ${CAMPAIGN_RULES.minDays} to ${CAMPAIGN_RULES.maxDays} days.`),
  equityOffered: z.number().describe(`For Equity: percentage of the company offered to all investors together, at most ${EQUITY_RULES.investorPoolMaxPct}. 0 for Royalty.`),
  profitShareOffered: z.number().describe(`For Royalty: percentage of revenue shared with investors, at most ${ROYALTY_RULES.revenueShareMaxPct}. 0 for Equity.`),
  royaltyRepaymentCap: z.number().describe(`For Royalty: investors are repaid until they receive this multiple (${ROYALTY_RULES.repaymentCapMin}-${ROYALTY_RULES.repaymentCapMax}).`),
  royaltyTermMonths: z.number().describe(`For Royalty: longest period revenue is shared, ${ROYALTY_RULES.termMonthsMin}-${ROYALTY_RULES.termMonthsMax} months.`),
  royaltyPayoutFrequency: z.enum(['MONTHLY', 'QUARTERLY', 'ANNUALLY']),
  royaltyPayoutBasis: z.enum(['NET_COLLECTED_REVENUE', 'ADJUSTED_PROJECT_PROFIT']),
  royaltyCommencementMonths: z.number().describe('Months after the raise closes before the first revenue-share period starts (0-24).'),
  useOfFunds: z.string().describe('How the money will be spent, as a short list with amounts or percentages adding up to the total.'),
  revenueForecast: z.string().describe('Revenue for years 1, 2 and 3 with the key assumptions, a few lines.'),
  expenseForecast: z.string().describe('Main costs for years 1-3, a few lines.'),
  profitForecast: z.string().describe('Profit or loss for years 1-3, a few lines.'),
  cashFlowForecast: z.string().describe('Cash flow over the first 2-3 years, including when cash turns positive.'),
  breakEvenAnalysis: z.string().describe('When and at what sales level the business breaks even.'),
  investorReturnSimulation: z.string().describe('What an investor of $1,000 could receive and when, under a base case; say returns are not guaranteed.'),
  campaignHeadline: z.string().describe('One punchy line, at most 120 characters.'),
  campaignShortPitch: z.string().describe('60-120 words that make an investor want to read on.'),
  campaignFullPitch: z.string().describe('The full story: problem, solution, market, traction, team, why now, how the money helps. 250-500 words.'),
  investorFaq: z.string().describe('4-6 likely investor questions with answers, as "Q: ... A: ..." lines.'),
  campaignRiskNote: z.string().describe('The main risks for investors in plain words, honest and specific.'),
});

const SYSTEM = `You help founders on 3JN Fund, a worldwide equity and revenue-share crowdfunding platform, prepare their raise.
From the founder's own description of their business, draft every remaining part of the raise for the founder to review.
Rules you must follow: amounts in US dollars; equity deals leave the founder at least ${EQUITY_RULES.founderMinPct}% (investors together at most ${EQUITY_RULES.investorPoolMaxPct}%);
revenue share at most ${ROYALTY_RULES.revenueShareMaxPct}% of revenue, repaid up to ${ROYALTY_RULES.repaymentCapMin}-${ROYALTY_RULES.repaymentCapMax}x within ${ROYALTY_RULES.termMonthsMin}-${ROYALTY_RULES.termMonthsMax} months;
a raise stays open ${CAMPAIGN_RULES.minDays}-${CAMPAIGN_RULES.maxDays} days.
Be realistic and specific to the business, sector and country. Never invent traction, customers, partners or figures the founder did not give: write forecasts as estimates with their assumptions, and
say where the founder must confirm a figure. Never promise returns. Write every text in the same language as the founder's summary.`;

const TASK = 'raise-autopilot';

/** The research is about the business itself (not the founder's wording of the offer), so an early start is reused. */
function researchFor(input: z.infer<typeof RaiseResearchInput>) {
  const { title, category, location, shortSummary, founderCountry, tradingMarkets } = input;
  return {
    maxSearches: 6,
    focus: 'this business in this location: local prices, volumes, costs, wages, rents, taxes, named competitors, comparable raises and regulation',
    subject: `The founder's business:\n${JSON.stringify({ title, category, location, shortSummary: shortSummary.trim(), founderCountry, tradingMarkets }, null, 2)}`,
  };
}

const TermsPart = Draft.pick({
  fundingType: true, fundingRequestAmount: true, minimumInvestmentAmount: true, successThresholdPct: true, campaignDurationDays: true,
  equityOffered: true, profitShareOffered: true, royaltyRepaymentCap: true, royaltyTermMonths: true, royaltyPayoutFrequency: true,
  royaltyPayoutBasis: true, royaltyCommencementMonths: true, useOfFunds: true,
});
const StoryPart = Draft.pick({ fullDescription: true, campaignRiskNote: true });
const ForecastsPart = Draft.pick({
  revenueForecast: true, expenseForecast: true, profitForecast: true, cashFlowForecast: true, breakEvenAnalysis: true, investorReturnSimulation: true,
});
const PitchPart = Draft.pick({ campaignHeadline: true, campaignShortPitch: true, campaignFullPitch: true });
const FaqPart = Draft.pick({ investorFaq: true });

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, Number.isFinite(v) ? v : lo));
const round1 = (v: number) => Math.round(v * 10) / 10;

export async function raiseAutopilot(raw: unknown) {
  const input = RaiseAutopilotInput.parse(raw);
  // What the founder wrote in their own words ("seeks US$2 million for a 15% equity stake") is the offer: it is used
  // exactly, unless they entered a figure in the form, which wins.
  const stated = parseStatedTerms(`${input.shortSummary}\n${input.founderProfile ?? ''}`.slice(0, 3000));
  const fundingType = input.fundingType ?? stated.fundingType;
  const amount = input.fundingRequestAmount ?? stated.amount;
  const exactAmount = input.fundingRequestAmount === undefined && stated.amount !== undefined;
  const equity = fundingType === 'Equity' ? (input.equityOffered ?? stated.equityPct) : undefined;
  const revenueShare = fundingType === 'Royalty' ? (input.profitShareOffered ?? stated.revenueSharePct) : undefined;
  const usd = (n: number) => `US$${n.toLocaleString('en-US')}`;
  const offer = [
    fundingType ? `The founder chose a ${fundingType === 'Equity' ? 'equity' : 'revenue-share (royalty)'} deal: keep it.` : 'Choose the deal type that suits this business best.',
    amount ? (exactAmount ? `The founder is raising ${usd(amount)}: use exactly this amount.` : `The founder needs about ${usd(amount)}: stay within 25% of it.`) : '',
    equity ? `The founder offers investors ${equity}% of the company in total: use exactly this.` : '',
    revenueShare ? `The founder offers investors ${revenueShare}% of revenue: use exactly this.` : '',
    'Every figure in the texts (use of funds, forecasts, investor returns, pitch, FAQ) must match this offer.',
  ].filter(Boolean);
  const brief = `The founder's business:\n${JSON.stringify(input, null, 2)}\n\n${offer.join('\n')}`;
  const research = researchFor(input);
  // The research brief is written once (often already, while the founder filled in step 1), then the raise is
  // written in parts at the same time: terms and the business story first, then forecasts, pitch and FAQ on the
  // final terms, so every figure matches.
  await prepareResearch({ task: TASK, system: SYSTEM, user: brief, research });
  const part = <T extends z.ZodTypeAny>(name: string, output: T, ask: string) =>
    runAi({ task: TASK, schemaName: `${TASK}-${name}`, system: SYSTEM, user: `${brief}\n\n${ask}`, output, effort: 'high', research }).then((r) => r.output as z.output<T>);

  const [rawTerms, story] = await Promise.all([
    part('terms', TermsPart, 'Now set the offer: deal type, amount, terms and how the money will be used.'),
    part('story', StoryPart, 'Now write the business description and the risk note for investors.'),
  ]);
  const terms = normaliseDraft(rawTerms, { fundingType, fundingRequestAmount: amount, exactAmount, equityOffered: equity, profitShareOffered: revenueShare });
  const agreed = `The offer is now fixed; every figure you write must match it exactly:\n${JSON.stringify(offerSummary(terms), null, 2)}\n\nThe business description: ${story.fullDescription}`;
  const [forecasts, pitch, faq] = await Promise.all([
    part('forecasts', ForecastsPart, `${agreed}\n\nNow write the financial forecasts and what an investor could receive.`),
    part('pitch', PitchPart, `${agreed}\n\nNow write the campaign headline and pitches.`),
    part('faq', FaqPart, `${agreed}\n\nNow write the investor FAQ.`),
  ]);
  return { ...story, ...forecasts, ...faq, ...terms, ...pitch, campaignHeadline: pitch.campaignHeadline.slice(0, 120) };
}

/** The terms the texts are written on (no texts, so the prompt stays short). */
function offerSummary(t: ReturnType<typeof normaliseDraft>) {
  const { useOfFunds, ...rest } = t as Record<string, unknown>;
  return { ...rest, useOfFunds };
}

/**
 * Starts the live research for a raise while the founder is still on step 1, so the autopilot can start writing
 * straight away. Free: the founder pays when the autopilot drafts the raise. The brief is kept for a day.
 */
export const RaiseResearchInput = RaiseAutopilotInput.pick({ title: true, category: true, location: true, shortSummary: true, founderCountry: true, tradingMarkets: true });

export async function raiseAutopilotResearch(raw: unknown) {
  const input = RaiseResearchInput.parse(raw);
  const research = researchFor(input);
  const r = await prepareResearch({ task: TASK, system: SYSTEM, user: research.subject, research });
  return { ready: true, sources: r.sources };
}

/** Holds every term of an AI-drafted raise to the platform rules, whatever the AI suggested. */
function normaliseDraft(
  d: z.output<typeof TermsPart> & { campaignHeadline?: string },
  fixed: { fundingType?: 'Equity' | 'Royalty'; fundingRequestAmount?: number; exactAmount?: boolean; equityOffered?: number; profitShareOffered?: number },
) {
  const type = fixed.fundingType ?? d.fundingType;
  const fundingRequestAmount = Math.round(
    fixed.fundingRequestAmount && fixed.exactAmount
      ? clamp(fixed.fundingRequestAmount, 1_000, 100_000_000)
      : fixed.fundingRequestAmount
        ? clamp(d.fundingRequestAmount, fixed.fundingRequestAmount * 0.75, fixed.fundingRequestAmount * 1.25)
        : clamp(d.fundingRequestAmount, 1_000, 10_000_000),
  );
  // The founder's own stake or revenue share is kept, held to the platform's limits.
  const equityOffered = type === 'Equity' ? round1(clamp(fixed.equityOffered ?? d.equityOffered, 1, EQUITY_RULES.investorPoolMaxPct)) : 0;
  const profitShareOffered = type === 'Royalty' ? round1(clamp(fixed.profitShareOffered ?? d.profitShareOffered, 1, ROYALTY_RULES.revenueShareMaxPct)) : 0;
  const royaltyRepaymentCap = round1(clamp(d.royaltyRepaymentCap, ROYALTY_RULES.repaymentCapMin, ROYALTY_RULES.repaymentCapMax));
  const royaltyTermMonths = Math.round(clamp(d.royaltyTermMonths, ROYALTY_RULES.termMonthsMin, ROYALTY_RULES.termMonthsMax));
  const minimumInvestmentAmount = Math.round(clamp(d.minimumInvestmentAmount, 10, 1_000));
  const terms = { type, fundingTarget: fundingRequestAmount, equityOffered, profitShareOffered, royaltyRepaymentCap, royaltyTermMonths };
  const problem = termsProblem(terms);
  if (problem) throw new Error(`AI terms break a rule: ${problem}`);
  const maximumInvestmentAmount = Math.max(minimumInvestmentAmount, Math.floor(maxInvestmentFor(terms)));

  return {
    ...d,
    fundingType: type,
    fundingRequestAmount,
    minimumInvestmentAmount,
    maximumInvestmentAmount,
    minimumFundingThreshold: Math.round(clamp(d.successThresholdPct, 50, 100)),
    campaignDurationDays: clampCampaignDays(d.campaignDurationDays),
    equityOffered,
    profitShareOffered,
    royaltyRepaymentCap,
    royaltyTermMonths,
    royaltyCommencementMonths: Math.round(clamp(d.royaltyCommencementMonths, 0, 24)),
    royaltyGraceDays: 30,
    ...(d.campaignHeadline !== undefined ? { campaignHeadline: d.campaignHeadline.slice(0, 120) } : {}),
  };
}

/**
 * Fix it with AI: after a reviewer requested changes, the AI revises the raise to answer every point (the
 * reviewer's note, the AI listing review and the risk assessment's key risks and questions). It never invents
 * facts: anything only the founder can supply is written as "[Founder to confirm: ...]" and listed, and the
 * raise cannot be resubmitted until those are replaced. The deal type stays the founder's.
 */
export const ReviseInput = z.object({
  project: z.record(z.string(), z.unknown()),
  feedback: z.object({
    reviewerNote: z.string().max(10_000).default(''),
    reviewIssues: z.array(z.object({ field: z.string(), severity: z.string(), problem: z.string(), fix: z.string() })).max(30).default([]),
    keyRisks: z.array(z.object({ title: z.string(), severity: z.string(), detail: z.string(), mitigation: z.string() })).max(10).default([]),
    questions: z.array(z.string()).max(10).default([]),
  }),
});

const Revision = Draft.extend({
  shortSummary: z.string().describe('The short summary, at most 300 characters, specific and free of unsupported claims.'),
  changes: z.array(z.string()).describe('What you changed and why, one plain line per change, in the order of the feedback.'),
  founderToDo: z.array(z.string()).describe('Facts only the founder can supply (e.g. the legal entity, letters of intent, a written funding commitment), one per line, matching the [Founder to confirm: ...] markers you left in the texts.'),
});

const REVISE_SYSTEM = `${SYSTEM}

You are now revising a raise that a reviewer sent back for changes. Answer every point of the feedback in the listing itself:
make the offer one consistent set of figures across every text (one equity or revenue-share percentage, the valuation it
implies, the minimum investment), remove or qualify claims the evidence does not support, close funding gaps honestly, and
answer each reviewer question in the pitch, FAQ or risk note. Where only the founder can supply a fact, write
"[Founder to confirm: <what is needed>]" at that place in the text and list it in founderToDo. Keep what was already good.`;

export async function reviseRaise(raw: unknown) {
  const input = ReviseInput.parse(raw);
  const p = input.project as Record<string, unknown>;
  const type = p.type === 'Royalty' ? 'Royalty' : 'Equity';
  const r = await runAi({
    task: 'raise-revise',
    system: REVISE_SYSTEM,
    user: `The raise as it stands:\n${JSON.stringify(p, null, 2)}\n\nThe feedback to answer:\n${JSON.stringify(input.feedback, null, 2)}\n\nKeep the ${type === 'Equity' ? 'equity' : 'revenue-share (royalty)'} deal type. The founder needs about $${Number(p.fundingRequestAmount) || 0}: stay within 25% of it unless the feedback requires otherwise.`,
    output: Revision,
    effort: 'high',
    research: { maxSearches: 4, focus: 'facts needed to answer the reviewer: competitors, prices, regulation and costs for this business in this country' },
  });
  const { changes, founderToDo, shortSummary, ...draft } = r.output;
  return {
    ...normaliseDraft(draft, { fundingType: type, fundingRequestAmount: Number(p.fundingRequestAmount) || undefined }),
    shortSummary: shortSummary.trim().slice(0, 300),
    changes: changes.filter(Boolean).slice(0, 20),
    founderToDo: founderToDo.filter(Boolean).slice(0, 15),
  };
}

/**
 * Financials autopilot: drafts the six financial texts of step 4 of "Start a raise" from what the
 * founder has already entered (the business, the amount, the offer terms and the use of funds),
 * so the forecasts and the investor return match the offer.
 */
export const RaiseFinancialsInput = z.object({
  title: z.string().trim().min(3).max(200),
  category: z.string().trim().max(120).optional(),
  location: z.string().trim().max(120).optional(),
  shortSummary: z.string().trim().min(20).max(1000),
  fullDescription: z.string().trim().max(10_000).optional(),
  fundingRequestAmount: z.number().positive().max(100_000_000),
  fundingType: z.enum(['Equity', 'Royalty']),
  equityOffered: z.number().min(0).max(100).optional(),
  profitShareOffered: z.number().min(0).max(100).optional(),
  royaltyRepaymentCap: z.number().min(0).max(10).optional(),
  royaltyTermMonths: z.number().min(0).max(600).optional(),
  royaltyPayoutFrequency: z.string().max(20).optional(),
  minimumInvestmentAmount: z.number().min(0).optional(),
  useOfFunds: z.string().trim().max(5000).optional(),
});
export type RaiseFinancialsInput = z.infer<typeof RaiseFinancialsInput>;

const FinancialsDraft = Draft.pick({
  revenueForecast: true,
  expenseForecast: true,
  profitForecast: true,
  cashFlowForecast: true,
  breakEvenAnalysis: true,
  investorReturnSimulation: true,
});

export async function raiseFinancials(raw: unknown) {
  const input = RaiseFinancialsInput.parse(raw);
  const offer =
    input.fundingType === 'Equity'
      ? `Equity: investors together get ${input.equityOffered ?? '?'}% of the company for $${input.fundingRequestAmount}.`
      : `Revenue share: investors get ${input.profitShareOffered ?? '?'}% of revenue, paid ${input.royaltyPayoutFrequency?.toLowerCase() ?? 'quarterly'}, until they have received ${input.royaltyRepaymentCap ?? '?'}x their money or ${input.royaltyTermMonths ?? '?'} months have passed.`;
  const user = `The founder's raise so far:\n${JSON.stringify(input, null, 2)}\n\nThe offer: ${offer}\n
Write the financial section of the raise: revenue, expenses, profit, cash flow, break-even, and what an investor of $1,000 could receive under this exact offer.
Use the amount and the use of funds above, and keep every figure consistent across the six texts.`;
  const r = await runAi({
    task: 'raise-financials',
    system: SYSTEM,
    user,
    output: FinancialsDraft,
    effort: 'high',
    research: { maxSearches: 6, focus: 'local selling prices, volumes, input costs, wages, rents, taxes, inflation and exchange rates for this exact business' },
  });
  return r.output;
}
