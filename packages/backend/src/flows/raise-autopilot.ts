import 'server-only';
import { z } from 'zod';
import { prepareResearch, runAi } from '../ai/gateway';
import { CAMPAIGN_RULES, EQUITY_RULES, ROYALTY_RULES, clampCampaignDays, maxInvestmentFor, termsProblem } from '@3jn/shared/deal-terms';
import { parseStatedTerms } from '@3jn/shared/parse-figures';
import { cleanVisuals } from '@3jn/shared/visuals';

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
  /** Anything else the founder wrote for the AI (their plan, figures, terms), in their own words. */
  founderNotes: z.string().trim().max(8000).optional(),
  /** Parts of the raise the founder already filled in themselves (field name to value): kept exactly. */
  founderFields: z.record(z.string().max(60), z.union([z.string().max(6000), z.number()])).optional(),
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
What the founder wrote is the source of truth. Use every figure, term, name, plan and fact they gave exactly as they wrote it:
never replace it with your own estimate, never round or "correct" it, and never contradict it in any text. Your own work
(and the research) only fills what the founder left out, and adds context around what they said.
Rules you must follow: amounts in US dollars; equity deals leave the founder at least ${EQUITY_RULES.founderMinPct}% (investors together at most ${EQUITY_RULES.investorPoolMaxPct}%);
revenue share at most ${ROYALTY_RULES.revenueShareMaxPct}% of revenue, repaid up to ${ROYALTY_RULES.repaymentCapMin}-${ROYALTY_RULES.repaymentCapMax}x within ${ROYALTY_RULES.termMonthsMin}-${ROYALTY_RULES.termMonthsMax} months;
a raise stays open ${CAMPAIGN_RULES.minDays}-${CAMPAIGN_RULES.maxDays} days.
Be realistic and specific to the business, sector and country. Never invent traction, customers, partners or figures the founder did not give: write forecasts as estimates with their assumptions, and
say where the founder must confirm a figure. Never promise returns. Write every text in the same language as the founder's summary.`;

const TASK = 'raise-autopilot';

/** The terms and facts the founder stated in their own words; null (or empty) when they said nothing about it. */
const FounderFacts = z.object({
  fundingType: z.enum(['Equity', 'Royalty']).nullable().describe('Equity if the founder offers shares or a stake in the company; Royalty if they offer a share of revenue or royalties. Null if they did not say.'),
  amountUsd: z.number().nullable().describe('The amount the founder says they are raising, in US dollars (convert only if they wrote another currency). Null if not stated.'),
  equityPct: z.number().nullable().describe('Percentage of the company offered to investors in total, as stated. Null if not stated.'),
  revenueSharePct: z.number().nullable().describe('Percentage of revenue shared with investors, as stated. Null if not stated.'),
  minimumInvestmentUsd: z.number().nullable().describe('Smallest investment accepted, as stated. Null if not stated.'),
  campaignDays: z.number().nullable().describe('How long the raise stays open, in days (1 month = 30 days), as stated. Null if not stated.'),
  successThresholdPct: z.number().nullable().describe('Percentage of the target the raise must reach to succeed, as stated. Null if not stated.'),
  repaymentCap: z.number().nullable().describe('For a revenue share: the multiple investors are repaid (e.g. 1.5 for 1.5x), as stated. Null if not stated.'),
  termMonths: z.number().nullable().describe('For a revenue share: the longest period revenue is shared, in months, as stated. Null if not stated.'),
  payoutFrequency: z.enum(['MONTHLY', 'QUARTERLY', 'ANNUALLY']).nullable().describe('How often investors are paid, as stated. Null if not stated.'),
  useOfFunds: z.string().nullable().describe("The founder's own breakdown of how the money will be spent, copied word for word. Null if not stated."),
  facts: z.array(z.string()).describe('Every other fact, figure, name, plan or claim the founder wrote (revenue, sales, prices, customers, team, partners, licences, timeline, traction), each copied word for word. Empty if none.'),
});
type FounderFacts = z.output<typeof FounderFacts>;

const FACTS_SYSTEM = `You read what a founder wrote about their business and their raise, and list exactly what they stated.
Copy, never invent: do not infer, estimate, complete or improve anything. Anything they did not clearly state is null (or left out of the list).`;

async function readFounderFacts(text: string): Promise<FounderFacts | null> {
  try {
    const r = await runAi({ task: TASK, schemaName: `${TASK}-facts`, system: FACTS_SYSTEM, user: `What the founder wrote:\n---\n${text}\n---`, output: FounderFacts, effort: 'low' });
    return r.output;
  } catch (e) {
    // The figures written in plain words are still read without the AI (parseStatedTerms).
    console.error('[raise-autopilot] could not read the founder facts', e instanceof Error ? e.message : e);
    return null;
  }
}

/** A term the founder gave that the platform rules do not allow, and the value used instead. */
export type TermNotice = { field: string; stated: number; used: number; min: number; max: number };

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
}).extend({
  budget: z
    .array(z.object({ item: z.string(), costUsd: z.number(), basis: z.string() }))
    .describe('Everything needed to build and run the business at the full scope the founder describes (never shrink it to a pilot unless the founder asks for one): land or rent, buildings (factory, warehouse, offices, shop), fit-out, parking, utilities and backup power, every machine and installation at the scale described (e.g. machines across a whole city), vehicles, licences and permits, insurance and security, staff until break-even, and working capital. A realistic local cost for each in US dollars from the research; basis says where it comes from.'),
  allocation: z
    .array(z.object({ label: z.string(), amountUsd: z.number() }))
    .describe("How this raise's amount is split (the use of funds as numbers): 3 to 8 items whose amounts add up exactly to the amount raised."),
});
const StoryPart = Draft.pick({ fullDescription: true, campaignRiskNote: true }).extend({
  businessFlow: z
    .array(z.object({ step: z.string(), detail: z.string() }))
    .describe('How the business makes money, as 3 to 6 steps in order, from where its inputs come from to who pays it (e.g. "Bottles collected" -> "Return machines pay deposits" -> "Washing and pelletising" -> "Pellets sold to manufacturers"). Short step names, one sentence of detail each, specific to this business.'),
});
const ForecastSeries = {
  years: z
    .array(z.object({ year: z.number().int(), revenueUsd: z.number(), costsUsd: z.number(), profitUsd: z.number(), cashUsd: z.number() }))
    .describe('Years 1, 2 and 3 as numbers in US dollars, exactly matching the forecast texts: revenue, total costs, profit (negative for a loss) and cash at the end of the year.'),
  breakEvenMonth: z.number().int().nullable().describe('The month (counted from the raise closing) when monthly revenue first covers monthly costs, or null if not within 3 years.'),
};
const ForecastsPart = Draft.pick({
  revenueForecast: true, expenseForecast: true, profitForecast: true, cashFlowForecast: true, breakEvenAnalysis: true, investorReturnSimulation: true,
}).extend({
  ...ForecastSeries,
  milestones: z
    .array(z.object({ month: z.number().int(), what: z.string() }))
    .describe('What the money does and when: 4 to 8 milestones in months after the raise closes (e.g. month 2 "site lease signed", month 6 "first machines installed").'),
});
const PitchPart = Draft.pick({ campaignHeadline: true, campaignShortPitch: true, campaignFullPitch: true });
const FaqPart = Draft.pick({ investorFaq: true });

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, Number.isFinite(v) ? v : lo));
const round1 = (v: number) => Math.round(v * 10) / 10;

export async function raiseAutopilot(raw: unknown) {
  const input = RaiseAutopilotInput.parse(raw);
  const typed = input.founderFields ?? {};
  const typedNum = (k: string) => (typeof typed[k] === 'number' && Number.isFinite(typed[k]) ? (typed[k] as number) : undefined);
  const typedText = (k: string) => (typeof typed[k] === 'string' && (typed[k] as string).trim() ? (typed[k] as string).trim() : undefined);

  // Everything the founder wrote is read for the terms and facts they stated. Order of precedence: what they typed in
  // the form, then what they wrote in words (read by the AI, with a plain-text reader as a backstop), then the AI.
  const words = [input.shortSummary, input.founderNotes ?? '', input.founderProfile ?? ''].filter(Boolean).join('\n\n');
  const research = researchFor(input);
  const [facts] = await Promise.all([
    readFounderFacts(words),
    // The research brief is written once (often already, while the founder filled in step 1).
    prepareResearch({ task: TASK, system: SYSTEM, user: research.subject, research }),
  ]);
  const stated = parseStatedTerms(words.slice(0, 10_000));
  const pick = <T>(...v: (T | null | undefined)[]) => v.find((x) => x !== undefined && x !== null) ?? undefined;
  const typedType = typedText('fundingType');
  const fundingType = pick<'Equity' | 'Royalty'>(input.fundingType, typedType === 'Equity' || typedType === 'Royalty' ? typedType : undefined, facts?.fundingType, stated.fundingType);
  const fixed = {
    fundingType,
    fundingRequestAmount: pick(input.fundingRequestAmount, typedNum('fundingRequestAmount'), facts?.amountUsd, stated.amount),
    exactAmount: true,
    equityOffered: fundingType === 'Equity' ? pick(input.equityOffered, typedNum('equityOffered'), facts?.equityPct, stated.equityPct) : undefined,
    profitShareOffered: fundingType === 'Royalty' ? pick(input.profitShareOffered, typedNum('profitShareOffered'), facts?.revenueSharePct, stated.revenueSharePct) : undefined,
    minimumInvestmentAmount: pick(typedNum('minimumInvestmentAmount'), facts?.minimumInvestmentUsd),
    campaignDurationDays: pick(typedNum('campaignDurationDays'), facts?.campaignDays),
    successThresholdPct: pick(typedNum('minimumFundingThreshold'), facts?.successThresholdPct),
    royaltyRepaymentCap: pick(typedNum('royaltyRepaymentCap'), facts?.repaymentCap),
    royaltyTermMonths: pick(typedNum('royaltyTermMonths'), facts?.termMonths),
    royaltyPayoutFrequency: pick(typedText('royaltyPayoutFrequency') as 'MONTHLY' | 'QUARTERLY' | 'ANNUALLY' | undefined, facts?.payoutFrequency),
  };
  const usd = (n: number) => `US$${n.toLocaleString('en-US')}`;
  const offer = [
    fundingType ? `The founder chose a ${fundingType === 'Equity' ? 'equity' : 'revenue-share (royalty)'} deal: keep it.` : 'Choose the deal type that suits this business best.',
    fixed.fundingRequestAmount ? `The founder is raising ${usd(fixed.fundingRequestAmount)}: use exactly this amount.` : '',
    fixed.equityOffered ? `The founder offers investors ${fixed.equityOffered}% of the company in total: use exactly this.` : '',
    fixed.profitShareOffered ? `The founder offers investors ${fixed.profitShareOffered}% of revenue: use exactly this.` : '',
    fixed.minimumInvestmentAmount ? `Minimum investment: ${usd(fixed.minimumInvestmentAmount)}, as the founder said.` : '',
    fixed.campaignDurationDays ? `The raise stays open ${fixed.campaignDurationDays} days, as the founder said.` : '',
    fixed.successThresholdPct ? `The raise succeeds at ${fixed.successThresholdPct}% of the target, as the founder said.` : '',
    fixed.royaltyRepaymentCap ? `Investors are repaid up to ${fixed.royaltyRepaymentCap}x, as the founder said.` : '',
    fixed.royaltyTermMonths ? `Revenue is shared for at most ${fixed.royaltyTermMonths} months, as the founder said.` : '',
    fixed.royaltyPayoutFrequency ? `Investors are paid ${fixed.royaltyPayoutFrequency.toLowerCase()}, as the founder said.` : '',
    'Every figure in the texts (use of funds, forecasts, investor returns, pitch, FAQ) must match this offer.',
  ].filter(Boolean);
  const useOfFunds = typedText('useOfFunds') ?? facts?.useOfFunds ?? undefined;
  const ownTexts = Object.fromEntries(Object.entries(typed).filter(([, v]) => typeof v === 'string' && v.trim()));
  const { founderNotes, founderFields: _ff, ...business } = input;
  const written = [
    founderNotes ? `Everything else the founder wrote (the source of truth; use all of it):\n---\n${founderNotes}\n---` : '',
    Object.keys(ownTexts).length ? `Parts of the raise the founder already wrote themselves. They are kept exactly as they are; everything you write must agree with them:\n${JSON.stringify(ownTexts, null, 2)}` : '',
    facts?.facts.length ? `Facts the founder stated (use each one as written; never contradict them):\n${facts.facts.map((f) => `- ${f}`).join('\n')}` : '',
    useOfFunds ? `The founder's own use of funds. Use this breakdown exactly (you may only tidy its layout, and convert it to US dollars if needed):\n${useOfFunds}` : '',
  ].filter(Boolean);
  const brief = `The founder's business:\n${JSON.stringify(business, null, 2)}\n\n${written.join('\n\n')}${written.length ? '\n\n' : ''}The offer:\n${offer.join('\n')}`;
  // The raise is written in parts at the same time: terms and the business story first, then forecasts, pitch and
  // FAQ on the final terms, so every figure matches.
  const part = <T extends z.ZodTypeAny>(name: string, output: T, ask: string) =>
    runAi({ task: TASK, schemaName: `${TASK}-${name}`, system: SYSTEM, user: `${brief}\n\n${ask}`, output, effort: 'high', research }).then((r) => r.output as z.output<T>);

  const [rawTerms, story] = await Promise.all([
    part('terms', TermsPart, 'Now cost the whole business the founder describes, item by item (budget), then set the offer: deal type, amount, terms and how the money will be used. Unless the founder gave an amount, the amount is what the budget adds up to, and the use of funds follows the budget line by line.'),
    part('story', StoryPart, 'Now write the business description and the risk note for investors.'),
  ]);
  const notices: TermNotice[] = [];
  const budget = (rawTerms.budget ?? []).filter((b) => Number.isFinite(b.costUsd) && b.costUsd > 0);
  const neededUsd = Math.ceil(budget.reduce((a, b) => a + b.costUsd, 0) / 1000) * 1000;
  // With no amount from the founder, the raise is the full cost of what they described, never a smaller guess.
  if (!fixed.fundingRequestAmount && neededUsd > 0) rawTerms.fundingRequestAmount = neededUsd;
  const terms = normaliseDraft(rawTerms, fixed, notices);
  // The founder's own amount is kept; if it cannot pay for everything they described, they are told, with the costing.
  const scopeGap = neededUsd > terms.fundingRequestAmount * 1.2 ? { neededUsd, raisingUsd: terms.fundingRequestAmount, items: budget } : null;
  const gapNote = scopeGap
    ? `\n\nThe full business described costs about US$${scopeGap.neededUsd.toLocaleString('en-US')} (${budget.map((b) => `${b.item}: US$${Math.round(b.costUsd).toLocaleString('en-US')}`).join('; ')}), more than this raise. Say plainly what this raise pays for, what it does not, and that the rest must be funded another way.`
    : '';
  const agreed = `The offer is now fixed; every figure you write must match it exactly:\n${JSON.stringify(offerSummary(terms), null, 2)}\n\nThe business description: ${story.fullDescription}${gapNote}`;
  const [forecasts, pitch, faq] = await Promise.all([
    part('forecasts', ForecastsPart, `${agreed}\n\nNow write the financial forecasts and what an investor could receive.`),
    part('pitch', PitchPart, `${agreed}\n\nNow write the campaign headline and pitches.`),
    part('faq', FaqPart, `${agreed}\n\nNow write the investor FAQ.`),
  ]);
  const { budget: _budget, allocation, ...draftTerms } = terms as typeof terms & { allocation?: { label: string; amountUsd: number }[] };
  const { businessFlow, ...storyTexts } = story;
  const { years, breakEvenMonth, milestones, ...forecastTexts } = forecasts;
  // The use of funds as numbers, held to the amount raised (scaled if the AI's split does not add up exactly).
  const split = (allocation ?? []).filter((a) => Number.isFinite(a.amountUsd) && a.amountUsd > 0);
  const splitTotal = split.reduce((a, b) => a + b.amountUsd, 0);
  const fundsSplit = splitTotal > 0 ? split.map((a) => ({ label: a.label, amountUsd: Math.round((a.amountUsd / splitTotal) * draftTerms.fundingRequestAmount) })) : [];
  const visuals = cleanVisuals({
    useOfFunds: fundsSplit,
    years,
    breakEvenMonth,
    businessFlow,
    milestones: [...(milestones ?? [])].sort((a, b) => a.month - b.month),
    scope: neededUsd > 0 ? { neededUsd, items: budget.map((b) => ({ item: b.item, costUsd: Math.round(b.costUsd) })) } : null,
  });
  return { ...storyTexts, ...forecastTexts, ...faq, ...draftTerms, ...pitch, campaignHeadline: pitch.campaignHeadline.slice(0, 120), notices, scopeGap, visuals };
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
  d: Omit<z.output<typeof TermsPart>, 'budget' | 'allocation'> & { budget?: unknown; allocation?: unknown; campaignHeadline?: string },
  fixed: {
    fundingType?: 'Equity' | 'Royalty';
    fundingRequestAmount?: number;
    exactAmount?: boolean;
    equityOffered?: number;
    profitShareOffered?: number;
    minimumInvestmentAmount?: number;
    campaignDurationDays?: number;
    successThresholdPct?: number;
    royaltyRepaymentCap?: number;
    royaltyTermMonths?: number;
    royaltyPayoutFrequency?: 'MONTHLY' | 'QUARTERLY' | 'ANNUALLY';
  },
  notices: TermNotice[] = [],
) {
  const type = fixed.fundingType ?? d.fundingType;
  /** The founder's value when they gave one (held to the rules, with a notice if a rule changed it), else the AI's. */
  const term = (field: string, founder: number | undefined, ai: number, min: number, max: number, round: (v: number) => number) => {
    if (founder === undefined) return round(clamp(ai, min, max));
    const used = round(clamp(founder, min, max));
    if (used !== founder) notices.push({ field, stated: founder, used, min, max });
    return used;
  };
  const fundingRequestAmount =
    fixed.fundingRequestAmount && !fixed.exactAmount
      ? Math.round(clamp(d.fundingRequestAmount, fixed.fundingRequestAmount * 0.75, fixed.fundingRequestAmount * 1.25))
      : term('fundingRequestAmount', fixed.fundingRequestAmount, d.fundingRequestAmount, 1_000, 100_000_000, Math.round);
  const equityOffered = type === 'Equity' ? term('equityOffered', fixed.equityOffered, d.equityOffered, 1, EQUITY_RULES.investorPoolMaxPct, round1) : 0;
  const profitShareOffered = type === 'Royalty' ? term('profitShareOffered', fixed.profitShareOffered, d.profitShareOffered, 1, ROYALTY_RULES.revenueShareMaxPct, round1) : 0;
  const royaltyRepaymentCap = term('royaltyRepaymentCap', type === 'Royalty' ? fixed.royaltyRepaymentCap : undefined, d.royaltyRepaymentCap, ROYALTY_RULES.repaymentCapMin, ROYALTY_RULES.repaymentCapMax, round1);
  const royaltyTermMonths = term('royaltyTermMonths', type === 'Royalty' ? fixed.royaltyTermMonths : undefined, d.royaltyTermMonths, ROYALTY_RULES.termMonthsMin, ROYALTY_RULES.termMonthsMax, Math.round);
  // The AI keeps the minimum low (at most $1,000) and the threshold at 50%+; a founder may choose any allowed value.
  const minimumInvestmentAmount = fixed.minimumInvestmentAmount === undefined
    ? Math.round(clamp(d.minimumInvestmentAmount, 10, 1_000))
    : term('minimumInvestmentAmount', fixed.minimumInvestmentAmount, 0, 10, Math.max(10, fundingRequestAmount), Math.round);
  const campaignDurationDays = term('campaignDurationDays', fixed.campaignDurationDays, d.campaignDurationDays, CAMPAIGN_RULES.minDays, CAMPAIGN_RULES.maxDays, (v) => clampCampaignDays(Math.round(v)));
  const minimumFundingThreshold = fixed.successThresholdPct === undefined
    ? Math.round(clamp(d.successThresholdPct, 50, 100))
    : term('minimumFundingThreshold', fixed.successThresholdPct, 0, 1, 100, Math.round);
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
    minimumFundingThreshold,
    campaignDurationDays,
    ...(fixed.royaltyPayoutFrequency ? { royaltyPayoutFrequency: fixed.royaltyPayoutFrequency } : {}),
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
    reviewerNote: z.string().max(20_000).default(''),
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

const RevisionMeta = {
  changes: z.array(z.string()).describe('What you changed in these parts and why, one plain line per change, in the order of the feedback.'),
  founderToDo: z.array(z.string()).describe('Facts only the founder can supply (e.g. the legal entity, letters of intent, a written funding commitment), one per line, matching the [Founder to confirm: ...] markers you left in these texts.'),
};
// No costing of the whole business here: the revision answers the feedback on the offer as it stands.
const ReviseTerms = TermsPart.omit({ budget: true, allocation: true }).extend(RevisionMeta);
const ReviseStory = Draft.pick({ fullDescription: true, campaignRiskNote: true }).extend({ shortSummary: Revision.shape.shortSummary, ...RevisionMeta });
const ReviseForecasts = Draft.pick({
  revenueForecast: true, expenseForecast: true, profitForecast: true, cashFlowForecast: true, breakEvenAnalysis: true, investorReturnSimulation: true,
}).extend(RevisionMeta);
const RevisePitch = PitchPart.extend(RevisionMeta);
const ReviseFaq = FaqPart.extend(RevisionMeta);

/**
 * Revises a raise sent back for changes. Written in parts at the same time (the offer and the story first, then the
 * forecasts, pitch and FAQ on the agreed offer), so it finishes well within a server request and every figure matches.
 */
/** Thrown between parts when this server request should stop and let the next one carry on (nothing is lost). */
export class RevisionPaused extends Error {}

export type RevisionSteps = {
  /** Parts already written by an earlier request, by name. */
  done?: Record<string, unknown>;
  /** Keeps a part as soon as it is written. */
  keep?: (name: string, output: unknown) => Promise<void>;
  /** Whether to stop before starting the next set of parts (this request has used most of its time). */
  pause?: () => boolean;
};

export async function reviseRaise(raw: unknown, steps: RevisionSteps = {}) {
  const input = ReviseInput.parse(raw);
  const done = steps.done ?? {};
  const p = input.project as Record<string, unknown>;
  const type = p.type === 'Royalty' ? 'Royalty' : 'Equity';
  const research = {
    maxSearches: 4,
    focus: 'facts needed to answer the reviewer: competitors, prices, regulation and costs for this business in this country',
    subject: `Revising the raise "${String(p.title ?? '')}" (${String(p.category ?? '')}, ${String(p.location ?? '')}): ${String(p.shortSummary ?? '')}\nThe reviewer asked for: ${input.feedback.reviewerNote.slice(0, 3000)}`,
  };
  // One research brief, shared by every part (kept, so a later request reuses it).
  if (!done.terms || !done.story) await prepareResearch({ task: 'raise-revise', system: REVISE_SYSTEM, user: research.subject, research });
  const brief = `The raise as it stands:\n${JSON.stringify(p, null, 2)}\n\nThe feedback to answer:\n${JSON.stringify(input.feedback, null, 2)}\n\nKeep the ${type === 'Equity' ? 'equity' : 'revenue-share (royalty)'} deal type. The founder needs about $${Number(p.fundingRequestAmount) || 0}: stay within 25% of it unless the feedback requires otherwise.`;
  const part = async <T extends z.ZodTypeAny>(name: string, output: T, ask: string): Promise<z.output<T>> => {
    const kept = output.safeParse(done[name]);
    if (kept.success) return kept.data;
    const r = await runAi({ task: 'raise-revise', schemaName: `raise-revise-${name}`, system: REVISE_SYSTEM, user: `${brief}\n\n${ask}`, output, effort: 'high', research });
    await steps.keep?.(name, r.output);
    return r.output as z.output<T>;
  };
  const between = () => {
    if (steps.pause?.()) throw new RevisionPaused();
  };

  if (!(done.terms && done.story)) between();
  const [termsOut, storyOut] = await Promise.all([
    part('terms', ReviseTerms, 'Revise only the offer and the use of funds now (the other parts are revised separately on the offer you set).'),
    part('story', ReviseStory, 'Revise only the short summary, the business description and the risk note now.'),
  ]);
  const { changes: c1, founderToDo: t1, ...rawTerms } = termsOut;
  const terms = normaliseDraft(rawTerms, { fundingType: type, fundingRequestAmount: Number(p.fundingRequestAmount) || undefined });
  const { changes: c2, founderToDo: t2, shortSummary, ...story } = storyOut;
  const agreed = `The revised offer is now fixed; every figure you write must match it exactly:\n${JSON.stringify(offerSummary(terms), null, 2)}\n\nThe revised business description: ${story.fullDescription}`;
  if (!(done.forecasts && done.pitch && done.faq)) between();
  const [forecastsOut, pitchOut, faqOut] = await Promise.all([
    part('forecasts', ReviseForecasts, `${agreed}\n\nRevise only the financial forecasts and the investor return now.`),
    part('pitch', RevisePitch, `${agreed}\n\nRevise only the campaign headline and pitches now.`),
    part('faq', ReviseFaq, `${agreed}\n\nRevise only the investor FAQ now.`),
  ]);
  const { changes: c3, founderToDo: t3, ...forecasts } = forecastsOut;
  const { changes: c4, founderToDo: t4, ...pitch } = pitchOut;
  const { changes: c5, founderToDo: t5, ...faq } = faqOut;
  const uniq = (xs: string[]) => [...new Set(xs.map((x) => x.trim()).filter(Boolean))];
  const { budget: _b, allocation: _a, ...termTexts } = terms as typeof terms & { budget?: unknown; allocation?: unknown };
  return {
    ...termTexts,
    ...story,
    ...forecasts,
    ...pitch,
    ...faq,
    campaignHeadline: pitch.campaignHeadline.slice(0, 120),
    shortSummary: shortSummary.trim().slice(0, 300),
    changes: uniq([...c1, ...c2, ...c3, ...c4, ...c5]).slice(0, 25),
    founderToDo: uniq([...t1, ...t2, ...t3, ...t4, ...t5]).slice(0, 15),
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

const FinancialsDraftTexts = Draft.pick({
  revenueForecast: true,
  expenseForecast: true,
  profitForecast: true,
  cashFlowForecast: true,
  breakEvenAnalysis: true,
  investorReturnSimulation: true,
});
const FinancialsDraft = FinancialsDraftTexts.extend(ForecastSeries);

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
  // The texts, plus the same figures as numbers for the charts.
  const { years, breakEvenMonth, ...texts } = r.output;
  return { ...texts, forecast: cleanVisuals({ years, breakEvenMonth }) };
}
