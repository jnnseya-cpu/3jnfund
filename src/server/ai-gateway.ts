import 'server-only';
import { z } from 'zod';
import { getDb, schema } from './db';
import { route, json, readJson, rateLimit, ApiError } from './http';
import { requireUser } from './auth';
import { adjustAcu } from './wallet';
import { discoverNiches } from '@/ai/flows/discover-niches';
import { generateReadinessScore } from '@/ai/flows/generate-readiness-score';
import { suggestFundingTerms } from '@/ai/flows/suggest-funding-terms';
import { generateFinancialProjections } from '@/ai/flows/generate-financial-projections';
import { generateCampaignPitch } from '@/ai/flows/generate-campaign-pitch';
import { chatAssistant } from '@/ai/flows/assistant-flow';

const FEATURES: Record<string, { flow: (input: any) => Promise<unknown>; acu: number }> = {
  NICHE_FINDER: { flow: discoverNiches, acu: 25 },
  PROJECT_READINESS: { flow: generateReadinessScore, acu: 50 },
  SUGGEST_TERMS: { flow: suggestFundingTerms, acu: 15 },
  FINANCIAL_PROJECTIONS: { flow: generateFinancialProjections, acu: 100 },
  PITCH_GENERATION: { flow: generateCampaignPitch, acu: 75 },
  CHAT_ASSISTANT: { flow: chatAssistant, acu: 5 },
};

const body = z.object({
  feature: z.string(),
  prompt: z.string().max(20_000).optional(),
  context: z.unknown().optional(),
  projectId: z.string().uuid().optional(),
});

export const aiGatewayPOST = route(async (req) => {
  const user = await requireUser();
  rateLimit(`ai:${user.id}`, 20, 60_000);
  const input = await readJson(req, body);
  const feature = FEATURES[input.feature];
  if (!feature) throw new ApiError(400, 'Unknown AI feature.', 'UNKNOWN_FEATURE');

  if (!process.env.GEMINI_API_KEY && !process.env.GOOGLE_GENAI_API_KEY) {
    throw new ApiError(503, 'AI features are not configured yet. Please try again later.', 'AI_NOT_CONFIGURED');
  }

  const free = user.role === 'SUPER_ADMIN';
  const balance = user.acuPaidBalance + user.acuPromoBalance;
  if (!free && balance < feature.acu) {
    throw new ApiError(402, `This needs ${feature.acu} AI credits; you have ${balance}. Please top up your wallet.`, 'INSUFFICIENT_CREDITS');
  }

  let flowInput: unknown = input.context ?? {};
  if (input.context === undefined && input.prompt) {
    try {
      flowInput = JSON.parse(input.prompt);
    } catch {
      flowInput = { prompt: input.prompt };
    }
  }

  const db = getDb();
  let result: unknown;
  try {
    result = await feature.flow(flowInput);
  } catch (e) {
    await db.insert(schema.aiRequests).values({
      userId: user.id,
      projectId: input.projectId ?? null,
      feature: input.feature,
      status: 'FAILED',
      error: e instanceof Error ? e.message.slice(0, 1000) : String(e),
    });
    throw new ApiError(502, 'The AI service could not complete this request. You have not been charged.', 'AI_FAILED');
  }

  const charge = free ? 0 : feature.acu;
  const request = await db.transaction(async (tx) => {
    const [r] = await tx
      .insert(schema.aiRequests)
      .values({
        userId: user.id,
        projectId: input.projectId ?? null,
        feature: input.feature,
        status: 'SUCCESS',
        model: 'googleai/gemini-2.5-flash',
        acuCharged: charge,
        output: result as object,
      })
      .returning();
    if (charge > 0) {
      await adjustAcu({ userId: user.id, amount: -charge, type: 'AI_DEBIT', note: input.feature, reference: r.id }, tx);
    }
    return r;
  });

  return json({ result: JSON.stringify(result), acuCharged: charge, requestId: request.id });
});
