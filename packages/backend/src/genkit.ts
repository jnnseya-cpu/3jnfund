import 'server-only';
import Handlebars from 'handlebars';
import type { z, ZodTypeAny } from 'zod';
import { runAi } from '@3jn/backend/ai/gateway';

/**
 * Drop-in replacement for the small part of Genkit the AI features used
 * (`ai.definePrompt` and `ai.defineFlow`). Prompts now run through the
 * multi-provider gateway (Claude, ChatGPT or Gemini) instead of Gemini only.
 */

type PromptConfig<I extends ZodTypeAny, O extends ZodTypeAny> = {
  name: string;
  input: { schema: I };
  output: { schema: O };
  system?: string;
  prompt: string;
};

const BASE_SYSTEM =
  'You work for 3JN Fund, an equity and share crowdfunding platform. Be accurate and specific, write in plain English, ' +
  'never invent facts about real companies or people, and do not give personal financial advice.';

/** Founder tools that must be grounded in live research, never generic knowledge. */
const DEEP_RESEARCH: Record<string, { maxSearches: number; focus: string }> = {
  discoverNichesPrompt: { maxSearches: 10, focus: 'unmet local demand, named competitors, start-up costs and prices in this location' },
  generateReadinessScorePrompt: { maxSearches: 6, focus: 'comparable businesses, market size, regulation and licences for this business here' },
  suggestFundingTermsPrompt: { maxSearches: 6, focus: 'comparable crowdfunding and small-business raises, valuations and revenue-based finance terms in this sector and country' },
  generateFinancialProjectionsPrompt: { maxSearches: 8, focus: 'local prices, costs, wages, rents, taxes, inflation and exchange rates for this business' },
  generateCampaignPitchPrompt: { maxSearches: 5, focus: 'verifiable market facts that support or challenge this pitch' },
};

function definePrompt<I extends ZodTypeAny, O extends ZodTypeAny>(config: PromptConfig<I, O>) {
  const template = Handlebars.compile(config.prompt, { noEscape: true });
  const system = config.system ? Handlebars.compile(config.system, { noEscape: true }) : null;
  return async (input: z.input<I>): Promise<{ output: z.output<O> }> => {
    const data = config.input.schema.parse(input);
    const res = await runAi({
      task: `prompt:${config.name}`,
      system: [BASE_SYSTEM, system ? system(data) : ''].filter(Boolean).join('\n\n'),
      user: template(data),
      output: config.output.schema,
      effort: DEEP_RESEARCH[config.name] ? 'high' : 'medium',
      research: DEEP_RESEARCH[config.name],
    });
    return { output: res.output as z.output<O> };
  };
}

type FlowConfig<I extends ZodTypeAny, O extends ZodTypeAny> = { name: string; inputSchema: I; outputSchema: O };

function defineFlow<I extends ZodTypeAny, O extends ZodTypeAny>(
  config: FlowConfig<I, O>,
  fn: (input: z.output<I>) => Promise<z.input<O>>
) {
  return async (input: z.input<I>): Promise<z.output<O>> => {
    const parsed = config.inputSchema.parse(input);
    return config.outputSchema.parse(await fn(parsed));
  };
}

export const ai = { definePrompt, defineFlow };
