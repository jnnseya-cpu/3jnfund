import { route, json, rateLimit } from '@3jn/backend/http';
import { requireUser } from '@3jn/backend/auth';
import { revisionStatus, startRevision } from '@3jn/backend/raise-revise';

export const dynamic = 'force-dynamic';
export const maxDuration = 300;

type Ctx = { params: Promise<{ slug: string }> };

/**
 * Fix it with AI: the founder's raise came back with changes requested. The AI revises it to answer the reviewer's
 * note, the AI listing review and the risk assessment, and saves it as the founder's draft, in the background.
 * POST starts it (or returns the run already going); GET reports where it stands. Nothing is submitted: the founder
 * checks the changes, fills in what only they know, previews, and decides to resubmit.
 */
export const POST = route<Ctx>(async (_req, { params }) => {
  const user = await requireUser();
  await rateLimit(`raise-revise:${user.id}`, 6, 60 * 60_000);
  return json(await startRevision(user, (await params).slug));
});

export const GET = route<Ctx>(async (_req, { params }) => {
  const user = await requireUser();
  return json(await revisionStatus(user.id, (await params).slug));
});
