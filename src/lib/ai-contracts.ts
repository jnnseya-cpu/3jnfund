/**
 * Shapes of AI tool results, shared by the backend (which validates every AI
 * response against them) and the frontend (which renders them).
 */
import { z } from 'zod';

/* generate-campaign-pitch */
export const GenerateCampaignPitchOutputSchema = z.object({
  shortPitch: z.string().describe('A short, public-facing pitch for the campaign (a one-sentence hook + a 60-120 word paragraph).'),
  longPitch: z.string().describe('A long-form, detailed project description for investors, structured with clear headings for the narrative, benefits, and risks, and including a disclaimer.'),
});
export type GenerateCampaignPitchOutput = z.infer<typeof GenerateCampaignPitchOutputSchema>;

/* generate-financial-projections */
export const ProjectionYearSchema = z.object({
  year: z.number(),
  revenue: z.number(),
  cogs: z.number(),
  grossMargin: z.number(),
  opex: z.number(),
  ebitda: z.number(),
});
export const CashflowQuarterSchema = z.object({
  year: z.number(),
  quarter: z.string(), // "Q1", "Q2", "Q3", "Q4"
  receipts: z.number(),
  payments: z.number(),
  netCashflow: z.number(),
});
export const GenerateFinancialProjectionsOutputSchema = z.object({
  projections: z.array(ProjectionYearSchema).describe('A 3-year annual P&L projection (revenues, COGS, gross margin, OpEx, EBITDA).'),
  cashflowForecast: z.array(CashflowQuarterSchema).describe('A 3-year quarterly cashflow forecast (receipts, payments, net cashflow).'),
  breakEvenAnalysis: z.string().describe('The break-even analysis (month & revenue).'),
  repaymentSchedule: z.string().describe('For royalty models, a projected monthly repayment schedule and the date when the investment multiple is expected to be reached under baseline, fast, and slow scenarios.'),
  equityValuationPath: z.string().describe('For equity models, projected exit valuation scenarios (baseline, high, low) and the implied ROI for investors.'),
  sensitivityAnalysis: z.string().describe('A summary of sensitivity analysis: +/- 20% scenarios for revenue & margin.'),
  assumptions: z.array(z.string()).describe('A list of key assumptions made for transparency.'),
});
export type GenerateFinancialProjectionsOutput = z.infer<typeof GenerateFinancialProjectionsOutputSchema>;

/* suggest-funding-terms */
export const SuggestFundingTermsOutputSchema = z.object({
  fundingAsk: z
    .string()
    .describe('Suggested funding ask amount (e.g., $100,000).'),
  equityPercentage: z
    .string()
    .describe('Suggested equity percentage to offer (e.g., 10%).'),
  royaltyTerms: z
    .string()
    .describe('Suggested royalty terms (e.g., 5% of revenue until 2x investment multiple).'),
  reasoning: z.string().describe('The reasoning behind the suggested terms.'),
});
export type SuggestFundingTermsOutput = z.infer<typeof SuggestFundingTermsOutputSchema>;

/* generate-blog-post */
export const GenerateBlogPostOutputSchema = z.object({
    title: z.string(),
    meta_title: z.string(),
    meta_description: z.string().max(160, "Meta description should be under 160 characters."),
    primary_keyword: z.string(),
    secondary_keywords: z.array(z.string()),
    excerpt: z.string(),
    content_markdown: z.string().describe("The full article content in Markdown format, with H1, H2, H3 headings, lists, and bold text."),
    hero_image_prompt: z.string().describe("A descriptive prompt for an AI image generator to create a hero image for the article."),
});
export type GenerateBlogPostOutput = z.infer<typeof GenerateBlogPostOutputSchema>;

/* generate-readiness-score */
export const GenerateReadinessScoreOutputSchema = z.object({
  competitivenessScore: z.number().min(0).max(10).describe('A score from 0 to 10 for market competitiveness.'),
  successScore: z.number().min(0).max(10).describe('A score from 0 to 10 for prospect of success.'),
  summary: z.string().describe('A 50-100 word justification for the scores.'),
  improvementPlan: z.array(z.string()).describe('A tailored, actionable improvement plan based on the scores.'),
});
export type GenerateReadinessScoreOutput = z.infer<typeof GenerateReadinessScoreOutputSchema>;

/* suggest-platform-fees */
export const SuggestPlatformFeesOutputSchema = z.object({
  suggestedOwnerFee: z.number().describe('The AI-suggested success fee for owners.'),
  suggestedInvestorFee: z.number().describe('The AI-suggested transaction fee for investors.'),
  reasoning: z.string().describe('A detailed explanation for the fee recommendations, considering market position, growth, and competitiveness.'),
});
export type SuggestPlatformFeesOutput = z.infer<typeof SuggestPlatformFeesOutputSchema>;
