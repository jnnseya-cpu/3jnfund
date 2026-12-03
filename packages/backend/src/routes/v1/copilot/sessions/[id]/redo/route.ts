import { z } from 'zod';
import { route, json, readJson, rateLimit } from '@3jn/backend/http';
import { requireRole } from '@3jn/backend/auth';
import { redo, sessionView } from '@3jn/backend/copilot';

type Ctx = { params: Promise<{ id: string }> };
const body = z.object({ stage: z.enum(['niches', 'plan', 'terms', 'projections', 'pitch', 'risk']) });

/** Regenerates one step and everything after it, at the usual credit prices. */
export const POST = route<Ctx>(async (req, { params }) => {
  const owner = await requireRole('PROJECT_OWNER');
  await rateLimit(`copilot-redo:${owner.id}`, 20, 60 * 60_000);
  const { stage } = await readJson(req, body);
  return json(await sessionView(await redo(owner.id, (await params).id, stage)));
});
