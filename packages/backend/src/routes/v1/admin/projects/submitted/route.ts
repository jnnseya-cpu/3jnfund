import { and, asc, desc, eq, ilike, inArray, isNotNull, isNull, or } from 'drizzle-orm';
import { getDb, schema } from '@3jn/backend/db';
import { route, json } from '@3jn/backend/http';
import { requireRole } from '@3jn/backend/auth';
import { toPublicProject } from '@3jn/backend/projects';
import { latestRisks } from '@3jn/backend/risk';

export const dynamic = 'force-dynamic';

const WAITING = ['PENDING_REVIEW', 'SUBMITTED'] as const;
const DECIDED = ['LIVE', 'FUNDED', 'CLOSED', 'REJECTED', 'REVISION_REQUESTED'] as const;

/**
 * Projects waiting for review, oldest first; with `?view=decided`, the 50 most recently decided; with `?view=all`, every
 * raise not yet removed (drafts too), most recently changed first; with `?view=withdrawn`, withdrawn raises (which an
 * admin can restore). Both can be searched by title or founder (`q`).
 * Each comes with its AI risk assessment, the state of the latest risk check and the AI listing review,
 * so reviewers see what the AI found without running (and paying for) anything again.
 */
export const GET = route(async (req) => {
  await requireRole('ADMIN', 'COMPLIANCE_OFFICER');
  const sp = new URL(req.url).searchParams;
  const view = sp.get('view');
  const decided = view === 'decided';
  const all = view === 'all';
  const withdrawn = view === 'withdrawn';
  const q = (sp.get('q') ?? '').trim().slice(0, 100).replace(/[%_\\]/g, (c) => `\\${c}`);
  const db = getDb();
  const p = schema.projects;
  const rows = await db
    .select({ project: p, ownerName: schema.users.name, ownerKyc: schema.users.kycStatus })
    .from(p)
    .innerJoin(schema.users, eq(p.ownerId, schema.users.id))
    .where(
      all || withdrawn
        ? and(withdrawn ? isNotNull(p.withdrawnAt) : isNull(p.withdrawnAt), q ? or(ilike(p.title, `%${q}%`), ilike(schema.users.name, `%${q}%`)) : undefined)
        : inArray(p.status, decided ? [...DECIDED] : [...WAITING]),
    )
    .orderBy(withdrawn ? desc(p.withdrawnAt) : decided || all ? desc(p.updatedAt) : asc(p.submittedAt))
    .limit(decided ? 50 : 200);

  const ids = rows.map((r) => r.project.id);
  const [risks, runs] = await Promise.all([
    latestRisks(ids, true),
    ids.length
      ? db
          .select({ subjectId: schema.agentRuns.subjectId, agent: schema.agentRuns.agent, status: schema.agentRuns.status, error: schema.agentRuns.error, output: schema.agentRuns.output, createdAt: schema.agentRuns.createdAt })
          .from(schema.agentRuns)
          .where(and(inArray(schema.agentRuns.subjectId, ids), inArray(schema.agentRuns.agent, ['risk-assessor', 'listing-review'])))
          .orderBy(desc(schema.agentRuns.createdAt))
      : Promise.resolve([]),
  ]);
  const latest = (id: string, agent: string) => runs.find((r) => r.subjectId === id && r.agent === agent);

  return json({
    projects: rows.map((r) => {
      const riskRun = latest(r.project.id, 'risk-assessor');
      const reviewRun = latest(r.project.id, 'listing-review');
      const review = reviewRun?.output as
        | { recommendation?: string; readinessScore?: number; summary?: string; strengths?: string[]; issues?: { field: string; severity: string; problem: string; fix: string }[] }
        | null
        | undefined;
      return {
        ...toPublicProject(r.project, r.ownerName),
        ownerKycStatus: r.ownerKyc,
        submittedAt: r.project.submittedAt?.toISOString() ?? null,
        reviewNotes: r.project.reviewNotes,
        outcome: r.project.outcome,
        withdrawn: Boolean(r.project.withdrawnAt),
        withdrawnAt: r.project.withdrawnAt?.toISOString() ?? null,
        readiness: r.project.readiness ?? null,
        risk: risks.get(r.project.id),
        riskRun: riskRun ? { status: riskRun.status, error: riskRun.error, at: riskRun.createdAt.toISOString() } : null,
        aiReview: reviewRun
          ? {
              status: reviewRun.status,
              error: reviewRun.error,
              at: reviewRun.createdAt.toISOString(),
              recommendation: review?.recommendation ?? null,
              readinessScore: review?.readinessScore ?? null,
              summary: review?.summary ?? '',
              strengths: review?.strengths ?? [],
              issues: review?.issues ?? [],
            }
          : null,
      };
    }),
  });
});
