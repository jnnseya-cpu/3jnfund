/**
 * @fileOverview AI agent to generate SEO-optimized blog articles.
 *
 * - generateBlogPost - A function that creates a draft blog post.
 * - GenerateBlogPostInput - The input type for the function.
 * - GenerateBlogPostOutput - The return type for the function.
 */

import { ai } from '@3jn/backend/genkit';
import { z } from 'zod';
import { GenerateBlogPostOutputSchema, type GenerateBlogPostOutput } from '@3jn/shared/ai-contracts';
export type { GenerateBlogPostOutput };


export const GenerateBlogPostInputSchema = z.object({
  topic: z.string().describe('The target topic for the blog article.'),
  language: z.enum(['en', 'fr', 'es']).default('en').describe('The language for the article (e.g., "en", "fr").'),
  countryContext: z.string().optional().describe('Country context examples to include, e.g., "DRC, Kenya"'),
});
export type GenerateBlogPostInput = z.infer<typeof GenerateBlogPostInputSchema>;



export async function generateBlogPost(input: GenerateBlogPostInput): Promise<GenerateBlogPostOutput> {
  return generateBlogPostFlow(input);
}

const generateBlogPostPrompt = ai.definePrompt({
  name: 'generateBlogPostPrompt',
  input: { schema: GenerateBlogPostInputSchema },
  output: { schema: GenerateBlogPostOutputSchema },
  prompt: `You are an expert SEO content writer specializing in financial technology and investment.

Your task is to write a long-form, SEO-optimized blog article for a crowdfunding platform named "3JN Fund".

**Instructions:**
- **Language:** Write the article in {{language}}.
- **Target Topic:** "{{topic}}"
- **Target Audience:** Beginner to intermediate investors and entrepreneurs.
- **Content Structure:** The article must include a main H1 title, several H2 and H3 headings for organization, and use bullet points or numbered lists where appropriate.
- **Tone:** The tone should be trustworthy, educational, and slightly inspirational.
- **Context:** Where relevant, include examples related to countries like the DRC, Kenya, Nigeria, or the UK/Europe.
- **Call to Action (CTA):** Naturally weave in a call-to-action, such as encouraging readers to "Create your 3JN Fund account" or "Browse live campaigns".
- **Output:** Your final output must be a single JSON object matching the required schema.

Generate the article now.
  `,
});

const generateBlogPostFlow = ai.defineFlow(
  {
    name: 'generateBlogPostFlow',
    inputSchema: GenerateBlogPostInputSchema,
    outputSchema: GenerateBlogPostOutputSchema,
  },
  async (input) => {
    const { output } = await generateBlogPostPrompt(input);
    return output!;
  }
);
