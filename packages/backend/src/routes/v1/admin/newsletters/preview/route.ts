import { route, json, readJson } from '@3jn/backend/http';
import { requireRole } from '@3jn/backend/auth';
import { newsletterSchema, renderNewsletter } from '@3jn/backend/newsletter';

export const POST = route(async (req) => {
  await requireRole('ADMIN');
  return json(renderNewsletter(await readJson(req, newsletterSchema)));
});
