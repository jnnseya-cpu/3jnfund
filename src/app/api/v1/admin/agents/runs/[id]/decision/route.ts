import { z } from 'zod';
import { eq } from 'drizzle-orm';
import { getDb, schema } from '@/server/db';
import { route, json, readJson, ApiError } from '@/server/http';
import { requireRole } from '@/server/auth';
import { decideRun } from '@/server/agents/core';

type Ctx = { params: Promise<{ id: string }> };
const body = z.object({ approve: z.boolean() });

/** A person approves (applies) or dismisses an agent's proposed action. */
export const POST = route<Ctx>(async (req, { params }) => {
  const { id } = await params;
  const [run] = await getDb().select({ agent: schema.agentRuns.agent }).from(schema.agentRuns).where(eq(schema.agentRuns.id, id));
  if (!run) throw new ApiError(404, 'Run not found.');
  // KYC decisions need compliance or admin; everything else needs an admin.
  const staff = run.agent === 'kyc-compliance' || run.agent === 'listing-review' ? await requireRole('ADMIN', 'COMPLIANCE_OFFICER') : await requireRole('ADMIN');
  const { approve } = await readJson(req, body);
  try {
    const updated = await decideRun(id, approve, staff.id);
    return json({ run: updated });
  } catch (e) {
    if (e instanceof ApiError) throw e;
    throw new ApiError(400, e instanceof Error ? e.message : 'Could not apply this decision.');
  }
});
