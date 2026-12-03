import { z } from 'zod';
import { route, json, readJson, ApiError, rateLimit } from '@3jn/backend/http';
import { requireRole } from '@3jn/backend/auth';
import { runAgent } from '@3jn/backend/agents/core';
import { background } from '@3jn/backend/context';
import { agentByKey } from '@3jn/backend/agents/defs';

type Ctx = { params: Promise<{ key: string }> };
const body = z.object({
  subjectId: z.string().max(80).optional(),
  /** Start the run and return at once (for long research agents); the result appears on the run. */
  background: z.boolean().optional(),
});

export const maxDuration = 300;

/** Runs an agent now (e.g. re-review a KYC application or produce a briefing). */
export const POST = route<Ctx>(async (req, { params }) => {
  const admin = await requireRole('ADMIN', 'COMPLIANCE_OFFICER');
  await rateLimit(`agent-manual:${admin.id}`, 30, 60 * 60_000);
  const { key } = await params;
  const def = agentByKey(key);
  if (!def) throw new ApiError(404, 'Unknown agent.');
  const { subjectId, background: later } = await readJson(req, body);
  if (def.subjectType && def.subjectType !== 'system' && !subjectId) throw new ApiError(400, 'Choose what this agent should review.');
  if (later) {
    background(() => runAgent(def, { trigger: 'manual', subjectId: subjectId ?? null, requestedBy: admin.id }), `agent:${key}`);
    return json({ run: null, started: true });
  }
  const run = await runAgent(def, { trigger: 'manual', subjectId: subjectId ?? null, requestedBy: admin.id });
  return json({ run });
});
