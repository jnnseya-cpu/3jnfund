import { z } from 'zod';
import { and, desc, eq } from 'drizzle-orm';
import { getDb, schema } from '@3jn/backend/db';
import { route, json, readJson, rateLimit, ApiError } from '@3jn/backend/http';
import { requireRole } from '@3jn/backend/auth';
import { background } from '@3jn/backend/context';
import { contentOf, createProject, projectInput, projectValues, updateDraft } from '@3jn/backend/project-create';
import { runAgent } from '@3jn/backend/agents/core';
import { riskAssessorAgent } from '@3jn/backend/agents/defs';
import { latestRisks } from '@3jn/backend/risk';
import { checkRaiseMedia } from '@3jn/backend/project-media';

export const dynamic = 'force-dynamic';
export const maxDuration = 300;

/** No server request runs longer than 300 seconds, so a run still "running" after this was cut off. */
const RUN_LIMIT_MS = 330_000;

const body = projectInput.passthrough().and(z.object({ projectId: z.string().uuid().optional() }));

async function ownDraft(ownerId: string, projectId: string) {
  const [p] = await getDb()
    .select()
    .from(schema.projects)
    .where(and(eq(schema.projects.id, projectId), eq(schema.projects.ownerId, ownerId)));
  return p ?? null;
}

/** Where the risk assessment of a draft stands: running, done (with the assessment), or stopped (with why). */
async function riskStatus(projectId: string, changedAt: Date) {
  const db = getDb();
  const [run] = await db
    .select({ id: schema.agentRuns.id, status: schema.agentRuns.status, error: schema.agentRuns.error, createdAt: schema.agentRuns.createdAt })
    .from(schema.agentRuns)
    .where(and(eq(schema.agentRuns.subjectId, projectId), eq(schema.agentRuns.agent, 'risk-assessor')))
    .orderBy(desc(schema.agentRuns.createdAt))
    .limit(1);
  const risk = (await latestRisks([projectId], true)).get(projectId);
  // Only an assessment of the raise as it is now counts.
  const current = risk && new Date(risk.assessedAt) >= changedAt ? risk : undefined;
  if (current) return { status: 'DONE' as const, projectId, risk: current };
  if (run?.status === 'RUNNING' && Date.now() - run.createdAt.getTime() < RUN_LIMIT_MS) return { status: 'RUNNING' as const, projectId };
  if (run && run.createdAt >= changedAt) {
    const stopped = run.status === 'RUNNING';
    return {
      status: 'STOPPED' as const,
      projectId,
      error: run.status === 'SKIPPED' ? 'AI is not set up on this platform yet.' : stopped ? 'The assessment took longer than the server allows. Its research was kept, so the next try is quicker.' : (run.error ?? 'The risk assessment did not finish.'),
    };
  }
  return { status: 'NONE' as const, projectId };
}

/**
 * Before a founder submits a raise, it is saved as a private draft and the AI risk analyst assesses it,
 * exactly as investors will see it (free for the founder). The assessment runs in the background:
 * this returns at once, and GET ?projectId= reports progress until the assessment is ready.
 */
export const POST = route(async (req) => {
  const owner = await requireRole('PROJECT_OWNER', 'ADMIN');
  await rateLimit(`risk-check:${owner.id}`, 15, 60 * 60_000);
  const { projectId: wanted, ...input } = await readJson(req, body);
  await checkRaiseMedia(owner.id, input as { imageUrl?: string; videoUrl?: string });

  // Reuse the founder's own draft when it can still be changed; otherwise start a new one.
  let projectId: string | null = null;
  if (wanted) {
    const own = await ownDraft(owner.id, wanted);
    if (own && ['DRAFT', 'REVISION_REQUESTED'].includes(own.status)) {
      // Saved again only when something changed, so an assessment of the same raise stays valid.
      const same = contentOf(own) === contentOf(projectValues(projectInput.parse({ ...input, status: 'DRAFT' })));
      if (same) {
        // Only the picture or video may have changed: save them without making the assessment out of date.
        const media = input as { imageUrl?: string; videoUrl?: string };
        await getDb()
          .update(schema.projects)
          .set({ imageUrl: media.imageUrl || null, videoUrl: media.videoUrl || null })
          .where(eq(schema.projects.id, own.id));
        projectId = own.id;
      } else {
        projectId = (await updateDraft(owner.id, own.id, { ...input, submit: false } as never)).id;
      }
    }
  }
  if (!projectId) projectId = (await createProject(owner, { ...input, status: 'DRAFT' })).id;

  const p = (await ownDraft(owner.id, projectId))!;
  const now = await riskStatus(projectId, p.updatedAt);
  if (now.status === 'DONE' || now.status === 'RUNNING') return json(now);

  const id = projectId;
  background(() => runAgent(riskAssessorAgent, { trigger: 'manual', subjectId: id, requestedBy: owner.id }), 'risk-check');
  return json({ status: 'RUNNING', projectId });
});

export const GET = route(async (req) => {
  const owner = await requireRole('PROJECT_OWNER', 'ADMIN');
  const projectId = new URL(req.url).searchParams.get('projectId') ?? '';
  if (!z.string().uuid().safeParse(projectId).success) throw new ApiError(400, 'Choose a raise.');
  const p = await ownDraft(owner.id, projectId);
  if (!p) throw new ApiError(404, 'Draft not found.', 'NOT_FOUND');
  return json(await riskStatus(projectId, p.updatedAt));
});

