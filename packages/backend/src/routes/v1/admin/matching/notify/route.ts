import { z } from 'zod';
import { eq } from 'drizzle-orm';
import { getDb, schema } from '@3jn/backend/db';
import { route, json, readJson, rateLimit, ApiError } from '@3jn/backend/http';
import { requireRole } from '@3jn/backend/auth';
import { emit, L } from '@3jn/backend/comms';
import { audit } from '@3jn/backend/audit';

const body = z.object({ investorId: z.string().uuid(), projectId: z.string().uuid() });

/** Sends an investor a notice (in-app and email, in their language) about an opportunity matched to them. */
export const POST = route(async (req) => {
  const staff = await requireRole('ADMIN');
  await rateLimit(`match-notify:${staff.id}`, 100, 60 * 60_000);
  const { investorId, projectId } = await readJson(req, body);
  const db = getDb();
  const [p] = await db.select({ title: schema.projects.title, slug: schema.projects.slug, status: schema.projects.status }).from(schema.projects).where(eq(schema.projects.id, projectId));
  if (!p) throw new ApiError(404, 'Project not found.', 'NOT_FOUND');
  if (p.status !== 'LIVE') throw new ApiError(409, 'Only live opportunities can be sent to investors.', 'NOT_LIVE');
  const [u] = await db.select({ id: schema.users.id }).from(schema.users).where(eq(schema.users.id, investorId));
  if (!u) throw new ApiError(404, 'Investor not found.', 'NOT_FOUND');
  await emit(
    'agent.user_notice',
    investorId,
    L(`An opportunity for you: ${p.title}`, `Une opportunité pour vous : ${p.title}`, { es: `Una oportunidad para usted: ${p.title}`, pt: `Uma oportunidade para si: ${p.title}`, sw: `Fursa kwa ajili yako: ${p.title}`, ar: `فرصة لك: ${p.title}` }),
    L('It matches the sectors and size of investment you are interested in.', 'Elle correspond aux secteurs et au montant d’investissement qui vous intéressent.', { es: 'Coincide con los sectores y el tamaño de inversión que le interesan.', pt: 'Corresponde aos setores e ao valor de investimento que lhe interessam.', sw: 'Inalingana na sekta na ukubwa wa uwekezaji unaokuvutia.', ar: 'تتوافق مع القطاعات وحجم الاستثمار الذي يهمك.' }),
    `/projects/${p.slug}`
  );
  await audit({ actorId: staff.id, action: 'matching.notified', entityType: 'project', entityId: projectId, details: { investorId } });
  return json({ ok: true });
});
