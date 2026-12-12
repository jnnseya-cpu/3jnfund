import 'server-only';
import { z } from 'zod';
import { route, json, readJson, rateLimit, ApiError } from './http';
import { requireUser, isStaff, STAFF_ROLES, type Role } from './auth';
import { adjustAcu } from './wallet';
import { runAi, AiNotConfiguredError, ProviderRefusalError, anyProviderConfigured } from './ai/gateway';
import { discoverNiches } from '@3jn/backend/flows/discover-niches';
import { generateReadinessScore } from '@3jn/backend/flows/generate-readiness-score';
import { suggestFundingTerms } from '@3jn/backend/flows/suggest-funding-terms';
import { generateFinancialProjections } from '@3jn/backend/flows/generate-financial-projections';
import { generateCampaignPitch } from '@3jn/backend/flows/generate-campaign-pitch';
import { chatAssistant } from '@3jn/backend/flows/assistant-flow';
import { suggestProjects } from '@3jn/backend/flows/suggest-projects';
import { generateShareAssets } from '@3jn/backend/flows/generate-share-assets';
import { generateBlogPost } from '@3jn/backend/flows/generate-blog-post';
import { suggestPlatformFees } from '@3jn/backend/flows/suggest-platform-fees';
import { raiseAutopilot, raiseAutopilotResearch, raiseFinancials } from '@3jn/backend/flows/raise-autopilot';

type Feature = {
  flow: (input: any) => Promise<unknown>;
  /** AI credits charged to non-staff users on success. */
  acu: number;
  /** Who may use it. Staff can use every feature free of charge. */
  roles: Role[] | 'any';
  /** A free step of a paid feature: the user must hold that feature's credits, and may start it this often per hour. */
  prepaidBy?: { feature: string; perHour: number };
};

const ALL: Role[] | 'any' = 'any';
const STAFF: Role[] = ['ADMIN', 'SUPER_ADMIN', 'COMPLIANCE_OFFICER', 'SUPPORT', 'ACCOUNTING_OPERATOR'];

/** Every AI feature reachable from the app, with its price and audience. */
export const FEATURES: Record<string, Feature> = {
  NICHE_FINDER: { flow: discoverNiches, acu: 25, roles: ALL },
  PROJECT_READINESS: { flow: generateReadinessScore, acu: 50, roles: ALL },
  SUGGEST_TERMS: { flow: suggestFundingTerms, acu: 15, roles: ALL },
  FINANCIAL_PROJECTIONS: { flow: generateFinancialProjections, acu: 100, roles: ALL },
  PITCH_GENERATION: { flow: generateCampaignPitch, acu: 75, roles: ALL },
  /** Drafts funding, terms, financials and pitch of a raise from the founder's step 1 (Start a raise). */
  RAISE_AUTOPILOT: { flow: raiseAutopilot, acu: 150, roles: ['PROJECT_OWNER', ...STAFF] },
  /** Starts the autopilot's live research while the founder is still on step 1 (paid for by RAISE_AUTOPILOT). */
  RAISE_AUTOPILOT_RESEARCH: { flow: raiseAutopilotResearch, acu: 0, roles: ['PROJECT_OWNER', ...STAFF], prepaidBy: { feature: 'RAISE_AUTOPILOT', perHour: 6 } },
  /** Drafts the financial texts of a raise (step 4 of Start a raise) from the terms the founder entered. */
  RAISE_FINANCIALS: { flow: raiseFinancials, acu: 100, roles: ['PROJECT_OWNER', ...STAFF] },
  CHAT_ASSISTANT: { flow: chatAssistant, acu: 5, roles: ALL },
  SUGGEST_PROJECTS: { flow: suggestProjects, acu: 10, roles: ['INVESTOR', ...STAFF] },
  SHARE_ASSETS: { flow: generateShareAssets, acu: 20, roles: ['PROJECT_OWNER', ...STAFF] },
  BLOG_POST: { flow: generateBlogPost, acu: 0, roles: ['ADMIN', 'SUPER_ADMIN'] },
  PLATFORM_FEES: { flow: suggestPlatformFees, acu: 0, roles: ['ADMIN', 'SUPER_ADMIN', 'ACCOUNTING_OPERATOR'] },
  READINESS_REVIEW: { flow: generateReadinessScore, acu: 0, roles: STAFF },
};

const body = z.object({
  feature: z.string(),
  prompt: z.string().max(20_000).optional(),
  context: z.unknown().optional(),
  projectId: z.string().uuid().optional(),
});

export const aiGatewayPOST = route(async (req) => {
  const user = await requireUser();
  await rateLimit(`ai:${user.id}`, 20, 60_000);
  const input = await readJson(req, body);
  const feature = FEATURES[input.feature];
  if (!feature) throw new ApiError(400, 'Unknown AI feature.', 'UNKNOWN_FEATURE');
  const staff = isStaff(user);
  if (feature.roles !== 'any' && !feature.roles.includes(user.role) && !(user.role === 'SUPER_ADMIN')) {
    throw new ApiError(403, 'This AI tool is not available for your account.', 'FORBIDDEN');
  }
  // A staff-only tool also needs staff powers (two-step sign-in on), like every other staff action.
  if (feature.roles !== 'any' && feature.roles.every((r) => STAFF_ROLES.includes(r)) && !staff) {
    throw new ApiError(403, 'Turn on two-step sign-in to use staff tools.', 'TWO_FACTOR_REQUIRED');
  }
  if (!(await anyProviderConfigured())) {
    throw new ApiError(503, 'AI features are not configured yet. Please try again later.', 'AI_NOT_CONFIGURED');
  }

  const charge = staff ? 0 : feature.acu;
  const balance = user.acuPaidBalance + user.acuPromoBalance;
  if (feature.prepaidBy && !staff) {
    const needed = FEATURES[feature.prepaidBy.feature]?.acu ?? 0;
    if (balance < needed) throw new ApiError(402, `This needs ${needed} AI credits; you have ${balance}. Please top up your wallet.`, 'INSUFFICIENT_CREDITS');
    await rateLimit(`ai:${input.feature}:${user.id}`, feature.prepaidBy.perHour, 3_600_000);
  }
  if (balance < charge) {
    throw new ApiError(402, `This needs ${charge} AI credits; you have ${balance}. Please top up your wallet.`, 'INSUFFICIENT_CREDITS');
  }

  let flowInput: unknown = input.context ?? {};
  if (input.context === undefined && input.prompt) {
    try {
      flowInput = JSON.parse(input.prompt);
    } catch {
      flowInput = { prompt: input.prompt };
    }
  }

  // Credits are taken before the AI runs (so parallel requests cannot all run on the same credits) and given back,
  // to the same kind of balance, if it fails.
  const debit = charge > 0 ? await adjustAcu({ userId: user.id, amount: -charge, type: 'AI_DEBIT', note: input.feature }) : null;
  const giveBack = async () => {
    if (!debit) return;
    const promo = debit.fromPromo;
    if (charge - promo > 0) await adjustAcu({ userId: user.id, amount: charge - promo, type: 'REVERSAL', note: `${input.feature} (failed)` }).catch(() => undefined);
    if (promo > 0) await adjustAcu({ userId: user.id, amount: promo, type: 'PROMO_GRANT', note: `${input.feature} (failed)` }).catch(() => undefined);
  };

  let result: unknown;
  try {
    result = await feature.flow(flowInput);
  } catch (e) {
    await giveBack();
    if (e instanceof z.ZodError) throw new ApiError(400, `Missing or invalid details: ${e.issues[0]?.path.join('.') || 'input'}.`, 'VALIDATION_ERROR');
    if (e instanceof AiNotConfiguredError) throw new ApiError(503, 'AI features are not configured yet.', 'AI_NOT_CONFIGURED');
    if (e instanceof ProviderRefusalError) throw new ApiError(422, 'The AI declined this request. Please rephrase it.', 'AI_REFUSED');
    console.error('[ai-gateway]', e);
    throw new ApiError(502, 'The AI service could not complete this request. You have not been charged.', 'AI_FAILED');
  }

  return json({ result: JSON.stringify(result), acuCharged: charge });
});

export { runAi };
