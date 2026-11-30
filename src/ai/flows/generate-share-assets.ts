
'use server';
/**
 * @fileOverview AI agent to generate multi-channel sharing assets for project growth.
 *
 * - generateShareAssets - Creates social, email, and WhatsApp templates.
 */

import { ai } from '@/ai/genkit';
import { z } from 'genkit';

const GenerateShareAssetsInputSchema = z.object({
  projectTitle: z.string(),
  shortSummary: z.string(),
  fundingType: z.enum(['Equity', 'Royalty', 'Hybrid']),
  targetAmount: z.number(),
  ownerName: z.string(),
});

const GenerateShareAssetsOutputSchema = z.object({
  whatsapp: z.array(z.string()).length(5),
  facebook: z.array(z.string()).length(5),
  linkedin: z.array(z.string()).length(5),
  email: z.array(z.object({ subject: z.string(), body: z.string() })).length(5),
  headlines: z.array(z.string()).length(10),
  videoScripts: z.array(z.string()).length(3),
});

export async function generateShareAssets(input: z.infer<typeof GenerateShareAssetsInputSchema>) {
  return generateShareAssetsFlow(input);
}

const prompt = ai.definePrompt({
  name: 'generateShareAssetsPrompt',
  input: { schema: GenerateShareAssetsInputSchema },
  output: { schema: GenerateShareAssetsOutputSchema },
  prompt: `You are an expert digital growth strategist for a crowdfunding platform.
  Generate a comprehensive "Distribution War Room" pack for the project "{{{projectTitle}}}".
  
  Details:
  - Summary: {{{shortSummary}}}
  - Model: {{{fundingType}}}
  - Objective: {{{targetAmount}}}
  - Founder: {{{ownerName}}}
  
  Instructions:
  1. WhatsApp (5): Short, personal, high-trust. Use emojis.
  2. Facebook (5): Community-focused, engaging story.
  3. LinkedIn (5): Professional, ROI-focused, industry relevance.
  4. Email (5): Structured investor outreach.
  5. Headlines (10): Hook-driven.
  6. Video Scripts (3): 30-second high-energy scripts.
  
  Maintain an institutional, high-alpha tone.`,
});

const generateShareAssetsFlow = ai.defineFlow(
  {
    name: 'generateShareAssetsFlow',
    inputSchema: GenerateShareAssetsInputSchema,
    outputSchema: GenerateShareAssetsOutputSchema,
  },
  async (input) => {
    const { output } = await prompt(input);
    return output!;
  }
);
