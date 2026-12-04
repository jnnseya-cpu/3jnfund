import { z } from 'zod';
import { route, json, readJson, ApiError } from '@3jn/backend/http';
import { background } from '@3jn/backend/context';
import { runAgent } from '@3jn/backend/agents/core';
import { agentByKey } from '@3jn/backend/agents/defs';
import { CONTINUABLE_AGENTS, verifyContinue } from '@3jn/backend/agents/continue';

export const maxDuration = 300;

const body = z.object({ agent: z.enum(CONTINUABLE_AGENTS), subjectId: z.string().uuid(), ts: z.number(), sig: z.string().max(200) });

/** Internal: runs one agent in this fresh request (signed by our own server). Answers at once; the work continues. */
export const POST = route(async (req) => {
  const input = await readJson(req, body);
  if (!verifyContinue(input.agent, input.subjectId, input.ts, input.sig)) throw new ApiError(401, 'Not allowed.', 'UNAUTHORIZED');
  if (input.agent === 'translate') {
    // A raise into every language: what this request has no time for continues in another one.
    background(async () => {
      const { translateAllLanguages } = await import('@3jn/backend/translate-raise');
      const { left } = await translateAllLanguages(input.subjectId, { budgetMs: 150_000 });
      if (left.length) {
        const { continueInNewRequest } = await import('@3jn/backend/agents/continue');
        await continueInNewRequest('translate', input.subjectId);
      }
    }, 'translate');
    return json({ started: true }, { status: 202 });
  }
  const def = agentByKey(input.agent)!;
  background(() => runAgent(def, { trigger: 'event', subjectId: input.subjectId }), `agent:${input.agent}`);
  return json({ started: true }, { status: 202 });
});
