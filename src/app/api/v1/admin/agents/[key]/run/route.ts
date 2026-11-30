import { z } from 'zod';
import { route, json, readJson, ApiError, rateLimit } from '@/server/http';
import { requireRole } from '@/server/auth';
import { runAgent } from '@/server/agents/core';
import { agentByKey } from '@/server/agents/defs';

type Ctx = { params: Promise<{ key: string }> };
const body = z.object({ subjectId: z.string().max(80).optional() });

export const maxDuration = 300;

/** Runs an agent now (e.g. re-review a KYC application or produce a briefing). */
export const POST = route<Ctx>(async (req, { params }) => {
  const admin = await requireRole('ADMIN', 'COMPLIANCE_OFFICER');
  rateLimit(`agent-manual:${admin.id}`, 30, 60 * 60_000);
  const { key } = await params;
  const def = agentByKey(key);
  if (!def) throw new ApiError(404, 'Unknown agent.');
  const { subjectId } = await readJson(req, body);
  if (def.subjectType && def.subjectType !== 'system' && !subjectId) throw new ApiError(400, 'Choose what this agent should review.');
  const run = await runAgent(def, { trigger: 'manual', subjectId: subjectId ?? null, requestedBy: admin.id });
  return json({ run });
});
