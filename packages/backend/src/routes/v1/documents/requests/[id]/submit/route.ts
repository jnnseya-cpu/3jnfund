import { z } from 'zod';
import { route, json, readJson, rateLimit } from '@3jn/backend/http';
import { requireUser } from '@3jn/backend/auth';
import { submitRequest } from '@3jn/backend/documents';

type Ctx = { params: Promise<{ id: string }> };
const body = z.object({ fileIds: z.array(z.string().uuid()).min(1).max(10), note: z.string().max(1000).optional() });

/** Upload the files for a requested document (upload them first with POST /files, purpose requested_document). */
export const POST = route<Ctx>(async (req, { params }) => {
  const user = await requireUser();
  await rateLimit(`doc-submit:${user.id}`, 30, 60 * 60_000);
  const { id } = await params;
  const input = await readJson(req, body);
  return json({ request: await submitRequest(user.id, id, input.fileIds, input.note) });
});
