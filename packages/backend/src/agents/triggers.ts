import 'server-only';
import { background as runLater } from '../context';
import { desc, eq } from 'drizzle-orm';
import { getDb, schema } from '../db';
import { runAgent } from './core';
import { kycComplianceAgent, listingReviewAgent, launchAnnouncerAgent, riskAssessorAgent, royaltyAuditorAgent } from './defs';

/**
 * Event hooks. Agents run after the response is sent, so users never wait on AI.
 * Failures are recorded on the agent run and never affect the triggering request.
 */
/** Runs after the response is sent, so users never wait on AI. */
const background = (task: () => Promise<unknown>) => runLater(task, 'agents');

export const onKycSubmitted = (applicationId: string) =>
  background(() => runAgent(kycComplianceAgent, { trigger: 'event', subjectId: applicationId }));

/**
 * A submitted project is risk-assessed first, then reviewed (the review can see the score).
 * `riskDone`: it was assessed just before submission and has not changed since.
 */
export const onProjectSubmitted = (projectId: string, opts: { riskDone?: boolean } = {}) =>
  background(async () => {
    // Investors and reviewers read every raise in their own language: translated once its risk assessment exists.
    const translate = () => import('../translate-raise').then((m) => m.queueTranslations(projectId)).catch((e) => console.error('[translate]', projectId, e instanceof Error ? e.message : e));
    if (opts.riskDone) {
      await translate();
      await runAgent(listingReviewAgent, { trigger: 'event', subjectId: projectId });
      return;
    }
    await runAgent(riskAssessorAgent, { trigger: 'event', subjectId: projectId });
    await translate();
    // The listing review gets its own request (and its own time) once the risk assessment is done.
    const { continueInNewRequest } = await import('./continue');
    if (!(await continueInNewRequest('listing-review', projectId))) await runAgent(listingReviewAgent, { trigger: 'event', subjectId: projectId });
  });

/** On launch: announce, and refresh the risk assessment if it is more than a day old. */
export const onProjectLive = (projectId: string) =>
  background(async () => {
    await runAgent(launchAnnouncerAgent, { trigger: 'event', subjectId: projectId });
    // Search and social-share text for the public raise page.
    const { refreshProjectSeo } = await import('../seo');
    await refreshProjectSeo(projectId).catch((e) => console.error('[seo] could not write search text', projectId, e instanceof Error ? e.message : e));
    const [latest] = await getDb()
      .select({ at: schema.riskAssessments.createdAt })
      .from(schema.riskAssessments)
      .where(eq(schema.riskAssessments.projectId, projectId))
      .orderBy(desc(schema.riskAssessments.createdAt))
      .limit(1);
    if (!latest || Date.now() - latest.at.getTime() > 86400_000) {
      await runAgent(riskAssessorAgent, { trigger: 'event', subjectId: projectId });
    }
    // Every language ready for investors (only what changed since submission is translated again).
    const { queueTranslations } = await import('../translate-raise');
    await queueTranslations(projectId).catch((e) => console.error('[translate]', projectId, e instanceof Error ? e.message : e));
  });

/** A founder reported a royalty period: the auditor checks it and approves clean reports. */
export const onRoyaltyEvidence = (periodId: string) =>
  background(() => runAgent(royaltyAuditorAgent, { trigger: 'event', subjectId: periodId }));
