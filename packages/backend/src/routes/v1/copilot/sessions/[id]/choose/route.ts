import { z } from 'zod';
import { route, json, readJson } from '@3jn/backend/http';
import { requireRole } from '@3jn/backend/auth';
import { chooseNiche, sessionView } from '@3jn/backend/copilot';

type Ctx = { params: Promise<{ id: string }> };
const body = z.object({ index: z.coerce.number().int().min(0).max(9) });

/** The founder picks one of the AI's business ideas; the copilot builds the rest. */
export const POST = route<Ctx>(async (req, { params }) => {
  const owner = await requireRole('PROJECT_OWNER');
  const { index } = await readJson(req, body);
  return json(await sessionView(await chooseNiche(owner.id, (await params).id, index)));
});
