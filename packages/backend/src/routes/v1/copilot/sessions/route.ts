import { route, json, readJson, rateLimit } from '@3jn/backend/http';
import { requireRole } from '@3jn/backend/auth';
import { copilotPricing, intakeSchema, listSessions, sessionView, startSession } from '@3jn/backend/copilot';

export const dynamic = 'force-dynamic';

/** The founder's copilot runs, newest first, with prices for both starting points. */
export const GET = route(async () => {
  const owner = await requireRole('PROJECT_OWNER');
  const sessions = await listSessions(owner.id);
  return json({ sessions: await Promise.all(sessions.map(sessionView)), pricing: { idea: copilotPricing('idea'), existing: copilotPricing('existing') } });
});

/** Starts a new run from the founder's answers. The AI works in the background. */
export const POST = route(async (req) => {
  const owner = await requireRole('PROJECT_OWNER');
  await rateLimit(`copilot-start:${owner.id}`, 10, 60 * 60_000);
  const s = await startSession(owner, await readJson(req, intakeSchema));
  return json(await sessionView(s), 201);
});
