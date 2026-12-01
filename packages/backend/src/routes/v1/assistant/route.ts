import { z } from 'zod';
import { route, json, readJson, rateLimit, rateLimitIp, ApiError } from '@3jn/backend/http';
import { getCurrentUser } from '@3jn/backend/auth';
import { askConcierge } from '@3jn/backend/agents/concierge';
import { AiNotConfiguredError, ProviderRefusalError, anyProviderConfigured } from '@3jn/backend/ai/gateway';

const body = z.object({
  message: z.string().trim().min(1).max(2000),
  history: z.array(z.object({ role: z.enum(['user', 'assistant']), content: z.string().max(4000) })).max(20).default([]),
});

/** Support Concierge chat. Free; signed-in users get answers about their own account. */
export const POST = route(async (req) => {
  const user = await getCurrentUser();
  if (user) rateLimit(`concierge:${user.id}`, 40, 60 * 60_000);
  else {
    rateLimitIp(req, 'concierge-anon', 15, 60 * 60_000);
    rateLimit('concierge-anon-global', 600, 60 * 60_000);
  }
  const input = await readJson(req, body);
  if (!(await anyProviderConfigured())) {
    throw new ApiError(503, 'The assistant is not available yet. Please try again later.', 'AI_NOT_CONFIGURED');
  }
  try {
    return json(await askConcierge({ user, message: input.message, history: input.history }));
  } catch (e) {
    if (e instanceof AiNotConfiguredError) throw new ApiError(503, 'The assistant is not available yet.', 'AI_NOT_CONFIGURED');
    if (e instanceof ProviderRefusalError) return json({ answer: "Sorry, I can't help with that. A member of our team can: please use the contact page.", links: [{ label: 'Contact us', href: '/contact' }], handoff: true });
    console.error('[concierge]', e);
    throw new ApiError(502, 'The assistant is having trouble right now. Please try again in a moment.', 'AI_FAILED');
  }
});
