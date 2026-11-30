import {genkit} from 'genkit';
import {googleAI} from '@genkit-ai/google-genai';

// If GEMINI_API_KEY is not set, the plugin still loads (apiKey: false) so the
// app can build and run; AI features will fail with a clear error when used.
export const ai = genkit({
  plugins: [
    googleAI({
      apiKey: process.env.GEMINI_API_KEY || false,
    }),
  ],
  model: 'googleai/gemini-2.5-flash',
});
