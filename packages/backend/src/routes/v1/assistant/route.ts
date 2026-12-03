import { z } from 'zod';
import { route, json, readJson, rateLimit, rateLimitIp, ApiError } from '@3jn/backend/http';
import { getCurrentUser, isStaff } from '@3jn/backend/auth';
import { askConcierge } from '@3jn/backend/agents/concierge';
import { AiNotConfiguredError, ProviderRefusalError, anyProviderConfigured } from '@3jn/backend/ai/gateway';
import { adjustAcu } from '@3jn/backend/wallet';
import { ASK_AI_ACU, ANON_FREE_USD, anonAllowanceUsed, anonUsage, recordAnonUse, visitorKeys } from '@3jn/backend/ask-ai';

const body = z.object({
  message: z.string().trim().min(1).max(2000),
  history: z.array(z.object({ role: z.enum(['user', 'assistant']), content: z.string().max(4000) })).max(20).default([]),
});

/** What Ask AI costs this person, for the chat window to show before they type. */
export const GET = route(async (req) => {
  const user = await getCurrentUser();
  if (user) {
    const staff = isStaff(user);
    return json({ signedIn: true, creditsPerAnswer: staff ? 0 : ASK_AI_ACU, balance: user.acuPaidBalance + user.acuPromoBalance });
  }
  const usage = await anonUsage(visitorKeys(req));
  return json({ signedIn: false, freeAllowanceUsd: ANON_FREE_USD, freeLeftUsd: Math.max(0, ANON_FREE_USD - usage.visitorUsd), signUpNeeded: anonAllowanceUsed(usage) });
});

/**
 * Ask AI. Visitors: free up to a small allowance, then they are asked to sign up.
 * Signed-in people: ASK_AI_ACU credits per answer (staff free). Nothing is charged for a failed answer.
 */
export const POST = route(async (req) => {
  const user = await getCurrentUser();
  if (user) await rateLimit(`concierge:${user.id}`, 40, 60 * 60_000);
  else {
    await rateLimitIp(req, 'concierge-anon', 15, 60 * 60_000);
    await rateLimit('concierge-anon-global', 600, 60 * 60_000);
  }
  const input = await readJson(req, body);
  if (!(await anyProviderConfigured())) {
    throw new ApiError(503, 'The assistant is not available yet. Please try again later.', 'AI_NOT_CONFIGURED');
  }

  const keys = user ? null : visitorKeys(req);
  const charge = user && !isStaff(user) ? ASK_AI_ACU : 0;
  if (keys && anonAllowanceUsed(await anonUsage(keys))) {
    throw new ApiError(402, "You've used your free Ask AI. Create a free account to keep chatting: you get 100 free AI credits.", 'SIGNUP_REQUIRED', {
      links: [{ label: 'Create a free account', href: '/signup' }, { label: 'Sign in', href: '/login' }],
    });
  }
  if (user && charge > user.acuPaidBalance + user.acuPromoBalance) {
    throw new ApiError(402, `Each Ask AI answer uses ${charge} AI credits, and your wallet is empty. Top up to keep chatting.`, 'INSUFFICIENT_CREDITS', {
      links: [{ label: 'Top up AI credits', href: '/dashboard/wallet' }],
    });
  }

  let answer: Awaited<ReturnType<typeof askConcierge>>;
  try {
    answer = await askConcierge({ user, message: input.message, history: input.history });
  } catch (e) {
    if (e instanceof AiNotConfiguredError) throw new ApiError(503, 'The assistant is not available yet.', 'AI_NOT_CONFIGURED');
    if (e instanceof ProviderRefusalError) return json({ answer: "Sorry, I can't help with that. A member of our team can: please use the contact page.", links: [{ label: 'Contact us', href: '/contact' }], handoff: true, creditsCharged: 0 });
    console.error('[concierge]', e);
    throw new ApiError(502, 'The assistant is having trouble right now. Please try again in a moment.', 'AI_FAILED');
  }

  const { costUsd, ...reply } = answer;
  if (keys) await recordAnonUse(keys, costUsd);
  if (user && charge > 0) await adjustAcu({ userId: user.id, amount: -charge, type: 'AI_DEBIT', note: 'ASK_AI' });
  return json({ ...reply, creditsCharged: charge });
});
