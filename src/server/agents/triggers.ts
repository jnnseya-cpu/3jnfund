import 'server-only';
import { after } from 'next/server';
import { desc, eq } from 'drizzle-orm';
import { getDb, schema } from '../db';
import { runAgent } from './core';
import { kycComplianceAgent, listingReviewAgent, launchAnnouncerAgent, riskAssessorAgent, royaltyAuditorAgent } from './defs';

/**
 * Event hooks. Agents run after the response is sent, so users never wait on AI.
 * Failures are recorded on the agent run and never affect the triggering request.
 */
function background(task: () => Promise<unknown>) {
  const safe = () => task().catch((e) => console.error('[agents] background run failed', e));
  try {
    after(safe);
  } catch {
    // Outside a request (scripts, tests): run without blocking.
    void safe();
  }
}

export const onKycSubmitted = (applicationId: string) =>
  background(() => runAgent(kycComplianceAgent, { trigger: 'event', subjectId: applicationId }));

/** A submitted project is risk-assessed first, then reviewed (the review can see the score). */
export const onProjectSubmitted = (projectId: string) =>
  background(async () => {
    await runAgent(riskAssessorAgent, { trigger: 'event', subjectId: projectId });
    await runAgent(listingReviewAgent, { trigger: 'event', subjectId: projectId });
  });

/** On launch: announce, and refresh the risk assessment if it is more than a day old. */
export const onProjectLive = (projectId: string) =>
  background(async () => {
    await runAgent(launchAnnouncerAgent, { trigger: 'event', subjectId: projectId });
    const [latest] = await getDb()
      .select({ at: schema.riskAssessments.createdAt })
      .from(schema.riskAssessments)
      .where(eq(schema.riskAssessments.projectId, projectId))
      .orderBy(desc(schema.riskAssessments.createdAt))
      .limit(1);
    if (!latest || Date.now() - latest.at.getTime() > 86400_000) {
      await runAgent(riskAssessorAgent, { trigger: 'event', subjectId: projectId });
    }
  });

/** A founder reported a royalty period: the auditor checks it and approves clean reports. */
export const onRoyaltyEvidence = (periodId: string) =>
  background(() => runAgent(royaltyAuditorAgent, { trigger: 'event', subjectId: periodId }));
