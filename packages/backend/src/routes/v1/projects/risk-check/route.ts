import { z } from 'zod';
import { and, eq, inArray } from 'drizzle-orm';
import { getDb, schema } from '@3jn/backend/db';
import { route, json, readJson, rateLimit, ApiError } from '@3jn/backend/http';
import { requireRole } from '@3jn/backend/auth';
import { createProject, projectInput, updateDraft } from '@3jn/backend/project-create';
import { runAgent } from '@3jn/backend/agents/core';
import { riskAssessorAgent } from '@3jn/backend/agents/defs';
import { latestRisks } from '@3jn/backend/risk';

export const dynamic = 'force-dynamic';
export const maxDuration = 300;

const body = projectInput.passthrough().and(z.object({ projectId: z.string().uuid().optional() }));

/**
 * Before a founder submits a raise, it is saved as a private draft and the AI risk analyst assesses it,
 * exactly as investors will see it. Free for the founder. Returns the draft's id and the assessment.
 */
export const POST = route(async (req) => {
  const owner = await requireRole('PROJECT_OWNER', 'ADMIN');
  rateLimit(`risk-check:${owner.id}`, 10, 60 * 60_000);
  const { projectId: wanted, ...input } = await readJson(req, body);
  const db = getDb();

  // Reuse the founder's own draft when it can still be changed; otherwise start a new one.
  let projectId: string | null = null;
  if (wanted) {
    const [own] = await db
      .select({ id: schema.projects.id })
      .from(schema.projects)
      .where(and(eq(schema.projects.id, wanted), eq(schema.projects.ownerId, owner.id), inArray(schema.projects.status, ['DRAFT', 'REVISION_REQUESTED'])));
    if (own) projectId = (await updateDraft(owner.id, own.id, { ...input, submit: false } as never)).id;
  }
  if (!projectId) projectId = (await createProject(owner, { ...input, status: 'DRAFT' })).id;

  const run = await runAgent(riskAssessorAgent, { trigger: 'manual', subjectId: projectId, requestedBy: owner.id });
  if (!run || run.status !== 'SUCCESS') {
    throw new ApiError(
      503,
      run?.status === 'SKIPPED' ? 'AI is not set up on this platform yet.' : 'The risk assessment did not finish. Please try again; it is free.',
      'RISK_FAILED',
      { projectId }
    );
  }
  const risk = (await latestRisks([projectId], true)).get(projectId);
  return json({ projectId, risk });
});
