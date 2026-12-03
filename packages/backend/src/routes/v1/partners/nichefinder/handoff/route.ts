import { z } from 'zod';
import { route, json, readJson, rateLimit } from '@3jn/backend/http';
import { requireUser } from '@3jn/backend/auth';
import { audit } from '@3jn/backend/audit';
import { connections, createHandoff, disconnect, safeReturnTo } from '@3jn/backend/partners/nichefinder';

const body = z.object({
  projectId: z.string().uuid(),
  /** Set when Niche Finder started the connection: its page to send the founder back to. */
  returnTo: z.string().max(2000).optional(),
  state: z.string().max(200).optional(),
});

/** The founder's successful raises and their Niche Finder connection; `returnTo` is checked when given. */
export const GET = route(async (req) => {
  const user = await requireUser();
  const returnTo = new URL(req.url).searchParams.get('returnTo');
  return json({ raises: await connections(user.id), returnToValid: returnTo ? Boolean(safeReturnTo(returnTo)) : null });
});

/** Connects a successful raise to Niche Finder; returns the address to send the founder to. */
export const POST = route(async (req) => {
  const user = await requireUser();
  await rateLimit(`nichefinder-handoff:${user.id}`, 20, 60 * 60_000);
  const { projectId, returnTo, state } = await readJson(req, body);
  const h = await createHandoff(user.id, projectId, { returnTo, state });
  await audit({ actorId: user.id, action: 'partner.nichefinder.connected', entityType: 'project', entityId: projectId, details: { fromNicheFinder: Boolean(returnTo) } });
  return json({ url: h.url, expiresAt: h.expiresAt });
});

/** Disconnects a raise from Niche Finder (?projectId=). */
export const DELETE = route(async (req) => {
  const user = await requireUser();
  const projectId = z.string().uuid().parse(new URL(req.url).searchParams.get('projectId'));
  const r = await disconnect(user.id, projectId);
  await audit({ actorId: user.id, action: 'partner.nichefinder.disconnected', entityType: 'project', entityId: projectId, details: r });
  return json(r);
});
