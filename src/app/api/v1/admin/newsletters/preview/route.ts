import { route, json, readJson } from '@/server/http';
import { requireRole } from '@/server/auth';
import { newsletterSchema, renderNewsletter } from '@/server/newsletter';

export const POST = route(async (req) => {
  await requireRole('ADMIN');
  return json(renderNewsletter(await readJson(req, newsletterSchema)));
});
