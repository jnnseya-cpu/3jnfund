import 'server-only';
import { z } from 'zod';
import { runAi } from '../ai/gateway';
import { CAMPAIGN_RULES, EQUITY_RULES, ROYALTY_RULES, clampCampaignDays, maxInvestmentFor, termsProblem } from '@3jn/shared/deal-terms';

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
  founderName: z.string().trim().max(200).optional(),
  founderProfile: z.string().trim().max(2000).optional(),
  /** What the founder already chose, if anything; the AI picks otherwise. */
  fundingType: z.enum(['Equity', 'Royalty']).optional(),
  /** Amount needed in USD, if the founder already wrote it. */
  fundingRequestAmount: z.number().positive().max(100_000_000).optional(),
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

const SYSTEM = `You help founders on 3JN Fund, a crowdfunding platform for businesses in Africa and beyond, prepare their raise.
From the founder's own description of their business, draft every remaining part of the raise for the founder to review.
Rules you must follow: amounts in US dollars; equity deals leave the founder at least ${EQUITY_RULES.founderMinPct}% (investors together at most ${EQUITY_RULES.investorPoolMaxPct}%);
revenue share at most ${ROYALTY_RULES.revenueShareMaxPct}% of revenue, repaid up to ${ROYALTY_RULES.repaymentCapMin}-${ROYALTY_RULES.repaymentCapMax}x within ${ROYALTY_RULES.termMonthsMin}-${ROYALTY_RULES.termMonthsMax} months;
a raise stays open ${CAMPAIGN_RULES.minDays}-${CAMPAIGN_RULES.maxDays} days.
Be realistic and specific to the business, sector and country. Never invent traction, customers, partners or figures the founder did not give: write forecasts as estimates with their assumptions, and
say where the founder must confirm a figure. Never promise returns. Write every text in the same language as the founder's summary.`;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, Number.isFinite(v) ? v : lo));
const round1 = (v: number) => Math.round(v * 10) / 10;

export async function raiseAutopilot(raw: unknown) {
  const input = RaiseAutopilotInput.parse(raw);
  const user = `The founder's business:\n${JSON.stringify(input, null, 2)}\n\n${
    input.fundingType ? `The founder chose a ${input.fundingType === 'Equity' ? 'equity' : 'revenue-share (royalty)'} deal: keep it.` : 'Choose the deal type that suits this business best.'
  }${input.fundingRequestAmount ? `\nThe founder needs about $${input.fundingRequestAmount}: stay within 25% of it.` : ''}`;
  const r = await runAi({
    task: 'raise-autopilot',
    system: SYSTEM,
    user,
    output: Draft,
    effort: 'high',
    research: { maxSearches: 10, focus: 'this business in this location: local prices, volumes, costs, wages, rents, taxes, named competitors, comparable raises and regulation' },
  });
  const d = r.output;

  // Hold every term to the platform rules, whatever the AI suggested.
  const type = input.fundingType ?? d.fundingType;
  const fundingRequestAmount = Math.round(
    input.fundingRequestAmount ? clamp(d.fundingRequestAmount, input.fundingRequestAmount * 0.75, input.fundingRequestAmount * 1.25) : clamp(d.fundingRequestAmount, 1_000, 10_000_000)
  );
  const equityOffered = type === 'Equity' ? round1(clamp(d.equityOffered, 1, EQUITY_RULES.investorPoolMaxPct)) : 0;
  const profitShareOffered = type === 'Royalty' ? round1(clamp(d.profitShareOffered, 1, ROYALTY_RULES.revenueShareMaxPct)) : 0;
  const royaltyRepaymentCap = round1(clamp(d.royaltyRepaymentCap, ROYALTY_RULES.repaymentCapMin, ROYALTY_RULES.repaymentCapMax));
  const royaltyTermMonths = Math.round(clamp(d.royaltyTermMonths, ROYALTY_RULES.termMonthsMin, ROYALTY_RULES.termMonthsMax));
  const minimumInvestmentAmount = Math.round(clamp(d.minimumInvestmentAmount, 10, 1_000));
  const terms = { type, fundingTarget: fundingRequestAmount, equityOffered, profitShareOffered, royaltyRepaymentCap, royaltyTermMonths };
  const problem = termsProblem(terms);
  if (problem) throw new Error(`Autopilot terms break a rule: ${problem}`);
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
    campaignHeadline: d.campaignHeadline.slice(0, 120),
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
    research: { maxSearches: 10, focus: 'local selling prices, volumes, input costs, wages, rents, taxes, inflation and exchange rates for this exact business' },
  });
  return r.output;
}
