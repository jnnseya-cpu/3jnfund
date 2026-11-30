import { eq, sql } from 'drizzle-orm';
import { getDb, schema } from '@/server/db';
import { route, json, readJson } from '@/server/http';
import { requireRole } from '@/server/auth';
import { newsletterSchema, renderNewsletter } from '@/server/newsletter';
import { audit } from '@/server/audit';

/**
 * Records the newsletter and counts recipients. Delivery needs an email
 * provider; until one is configured the newsletter is stored as QUEUED.
 */
export const POST = route(async (req) => {
  const admin = await requireRole('ADMIN');
  const input = await readJson(req, newsletterSchema);
  const { subject, preview } = renderNewsletter(input);
  const db = getDb();
  const roleFilter =
    input.audience === 'investors' ? eq(schema.users.role, 'INVESTOR') : input.audience === 'project_owners' ? eq(schema.users.role, 'PROJECT_OWNER') : undefined;
  const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(schema.users).where(roleFilter);
  const [row] = await db
    .insert(schema.newsletters)
    .values({ audience: input.audience, topic: input.topic, subject, message: input.message, ctaUrl: input.ctaUrl || null, ctaLabel: input.ctaLabel ?? null, status: 'QUEUED', recipientCount: n, sentBy: admin.id })
    .returning();
  await audit({ actorId: admin.id, action: 'newsletter.queued', entityType: 'newsletter', entityId: row.id, details: { audience: input.audience, recipients: n } });
  return json({ id: row.id, subject, preview, status: row.status, recipientCount: n });
});
