import { timingSafeEqual } from 'node:crypto';
import { and, eq, inArray, notExists, sql } from 'drizzle-orm';
import { getDb, schema } from '@/server/db';
import { route, json, ApiError } from '@/server/http';
import { runAgent } from '@/server/agents/core';
import { opsMonitorAgent, kycComplianceAgent, listingReviewAgent } from '@/server/agents/defs';

export const dynamic = 'force-dynamic';
export const maxDuration = 300;

function authorised(req: Request) {
  const secret = process.env.CRON_SECRET;
  const got = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '') ?? '';
  if (!secret || got.length !== secret.length) return false;
  return timingSafeEqual(Buffer.from(got), Buffer.from(secret));
}

/**
 * Scheduled agent work (call daily, e.g. from Vercel Cron or any scheduler,
 * with "Authorization: Bearer $CRON_SECRET"):
 * - the operations briefing
 * - catch-up reviews for submissions no agent has looked at yet
 */
export const GET = route(async (req) => {
  if (!authorised(req)) throw new ApiError(401, 'Unauthorised.');
  const db = getDb();
  const r = schema.agentRuns;

  const kycMissed = await db
    .select({ id: schema.kycApplications.id })
    .from(schema.kycApplications)
    .where(and(eq(schema.kycApplications.status, 'SUBMITTED'), notExists(db.select().from(r).where(and(eq(r.agent, 'kyc-compliance'), sql`${r.subjectId} = ${schema.kycApplications.id}::text`)))))
    .limit(25);
  const projectsMissed = await db
    .select({ id: schema.projects.id })
    .from(schema.projects)
    .where(and(inArray(schema.projects.status, ['PENDING_REVIEW', 'SUBMITTED']), notExists(db.select().from(r).where(and(eq(r.agent, 'listing-review'), sql`${r.subjectId} = ${schema.projects.id}::text`)))))
    .limit(25);

  for (const k of kycMissed) await runAgent(kycComplianceAgent, { trigger: 'schedule', subjectId: k.id });
  for (const p of projectsMissed) await runAgent(listingReviewAgent, { trigger: 'schedule', subjectId: p.id });
  const briefing = await runAgent(opsMonitorAgent, { trigger: 'schedule' });

  return json({ kycReviewed: kycMissed.length, projectsReviewed: projectsMissed.length, briefing: briefing?.status ?? 'skipped' });
});
