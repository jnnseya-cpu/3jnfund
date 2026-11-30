
import { genkit } from 'genkit';
import { googleAI } from '@genkit-ai/google-genai';

/**
 * @fileOverview Gemini Sovereign Node.
 */

const ai = genkit({
  plugins: [googleAI({ apiKey: process.env.GEMINI_API_KEY })],
  model: 'googleai/gemini-1.5-flash'
});

export async function executeGeminiRequest(prompt: string, model: string = 'gemini-1.5-flash') {
  const result = await ai.generate({
    model: `googleai/${model}`,
    prompt: prompt
  });

  return {
    text: result.text,
    usage: {
      inputTokens: result.usage?.inputTokens || 0,
      outputTokens: result.usage?.outputTokens || 0
    },
    model: model,
    provider: 'GOOGLE_GEMINI'
  };
}
