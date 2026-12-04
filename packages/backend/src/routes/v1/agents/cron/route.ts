import { timingSafeEqual } from 'node:crypto';
import { and, eq, inArray, notExists, sql } from 'drizzle-orm';
import { getDb, schema } from '@3jn/backend/db';
import { route, json, ApiError } from '@3jn/backend/http';
import { runAgent } from '@3jn/backend/agents/core';
import { opsMonitorAgent, kycComplianceAgent, listingReviewAgent, riskAssessorAgent } from '@3jn/backend/agents/defs';
import { staleLiveProjects } from '@3jn/backend/risk';
import { runLifecycle } from '@3jn/backend/lifecycle';
import { runRoyalties } from '@3jn/backend/royalty';
import { refreshRatesIfStale } from '@3jn/backend/fx';
import { reconcileProviderPayments, reconcileStripeCheckouts } from '@3jn/backend/payments';
import { runDocumentChores } from '@3jn/backend/documents';
import { sweepLimits } from '@3jn/backend/security/limits';
import { reportNewErrors } from '@3jn/backend/error-watch';
import { kickAbandoned } from '@3jn/backend/copilot';
import { fillMissingVisuals } from '@3jn/backend/flows/raise-visuals';
import { translateOutdated } from '@3jn/backend/translate-raise';

export const dynamic = 'force-dynamic';
export const maxDuration = 300;

function authorised(req: Request) {
  const secret = process.env.CRON_SECRET;
  const got = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '') ?? '';
  if (!secret || got.length !== secret.length) return false;
  return timingSafeEqual(Buffer.from(got), Buffer.from(secret));
}

/**
 * Scheduled automation (call hourly or daily, e.g. from Vercel Cron, with
 * "Authorization: Bearer $CRON_SECRET"):
 * - the funding lifecycle (close raises, payouts, refunds, stale checkouts)
 * - the operations briefing
 * - catch-up reviews for submissions no agent has looked at yet
 */
export const GET = route(async (req) => {
  if (!authorised(req)) throw new ApiError(401, 'Unauthorised.');
  const db = getDb();
  const r = schema.agentRuns;

  // Mobile-money payments whose webhook never arrived: confirm or release them before closing raises.
  const mobileMoney = await reconcileProviderPayments().catch((e) => ({ error: e instanceof Error ? e.message : String(e) }));
  // Card payments whose webhook never arrived (wrong endpoint, missing event or secret): apply them now.
  const cardPayments = await reconcileStripeCheckouts(72).catch((e) => ({ error: e instanceof Error ? e.message : String(e) }));
  // Money first: close raises, pay founders, refund failed raises.
  const lifecycle = await runLifecycle();
  // Revenue-share servicing: new periods, overdue reports and payments, remittance retries.
  const royalties = await runRoyalties();
  // Agreements for funded raises, and reminders for unsigned agreements and overdue documents.
  const documents = await runDocumentChores();
  // Exchange rates for local-currency equivalents (display only).
  const fxRefreshed = await refreshRatesIfStale().catch(() => 0);
  // Expired sign-in and request limits.
  await sweepLimits().catch(() => undefined);
  // New errors from the live site: AI triage, then a GitHub issue (server errors also get an auto-fix pull request).
  const errorReports = await reportNewErrors().catch((e) => ({ error: e instanceof Error ? e.message : String(e) }));
  // Launch Copilot runs the founder walked away from: carry each on by one step.
  const copilotResumed = await kickAbandoned().catch((e) => ({ error: e instanceof Error ? e.message : String(e) }));
  // Raises whose charts could not be drawn when they were saved.
  const chartsDrawn = await fillMissingVisuals().catch((e) => ({ error: e instanceof Error ? e.message : String(e) }));
  // Raises whose translations are missing or older than their texts (e.g. after a weekly risk update).
  const translations = await translateOutdated().catch((e) => ({ error: e instanceof Error ? e.message : String(e) }));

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
  // Weekly refresh of risk assessments for live deals (and any that never had one).
  const stale = await staleLiveProjects(7, 20);
  for (const p of stale.rows) await runAgent(riskAssessorAgent, { trigger: 'schedule', subjectId: p.id });
  // AI search text for live raises that do not have it yet.
  const { projectsMissingSeo, refreshProjectSeo } = await import('@3jn/backend/seo');
  let seoWritten = 0;
  for (const p of await projectsMissingSeo(5)) {
    if (await refreshProjectSeo(p.id).catch(() => null)) seoWritten++;
  }
  const briefing = await runAgent(opsMonitorAgent, { trigger: 'schedule' });

  return json({ lifecycle, royalties, documents, kycReviewed: kycMissed.length, projectsReviewed: projectsMissed.length, risksRefreshed: stale.rows.length, seoWritten, briefing: briefing?.status ?? 'skipped', fxRefreshed, mobileMoney, cardPayments, errorReports, copilotResumed, chartsDrawn, translations });
});
