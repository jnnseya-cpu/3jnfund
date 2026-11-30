
import { executeGeminiRequest } from './providers/gemini';
import { FEATURE_PROMPTS } from './promptTemplates';

/**
 * @fileOverview AI Feature Router.
 */

export async function routeAiRequest(feature: string, input: string) {
  const basePrompt = FEATURE_PROMPTS[feature] || FEATURE_PROMPTS['ADMIN_INSIGHT'];
  const fullPrompt = `${basePrompt}\n\nContext Data: ${input}`;

  // Defaulting to Gemini 1.5 Flash for cost efficiency
  return executeGeminiRequest(fullPrompt, 'gemini-1.5-flash');
}
