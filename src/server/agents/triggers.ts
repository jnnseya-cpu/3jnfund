import 'server-only';
import { after } from 'next/server';
import { runAgent } from './core';
import { kycComplianceAgent, listingReviewAgent, launchAnnouncerAgent } from './defs';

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

export const onProjectSubmitted = (projectId: string) =>
  background(() => runAgent(listingReviewAgent, { trigger: 'event', subjectId: projectId }));

export const onProjectLive = (projectId: string) =>
  background(() => runAgent(launchAnnouncerAgent, { trigger: 'event', subjectId: projectId }));
