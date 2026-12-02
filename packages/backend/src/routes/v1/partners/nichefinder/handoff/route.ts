import { z } from 'zod';
import { route, json, readJson, rateLimit } from '@3jn/backend/http';
import { requireUser } from '@3jn/backend/auth';
import { audit } from '@3jn/backend/audit';
import { createHandoff } from '@3jn/backend/partners/nichefinder';

const body = z.object({ projectId: z.string().uuid() });

/** The founder carries their funded raise over to Niche Finder: returns the one-time link to open. */
export const POST = route(async (req) => {
  const user = await requireUser();
  rateLimit(`nichefinder-handoff:${user.id}`, 20, 60 * 60_000);
  const { projectId } = await readJson(req, body);
  const h = await createHandoff(user.id, projectId);
  await audit({ actorId: user.id, action: 'partner.nichefinder.handoff', entityType: 'project', entityId: projectId, details: { expiresAt: h.expiresAt } });
  return json({ url: h.url, expiresAt: h.expiresAt });
});
