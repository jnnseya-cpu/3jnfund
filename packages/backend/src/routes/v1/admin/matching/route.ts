import { and, eq, inArray } from 'drizzle-orm';
import { getDb, schema } from '@3jn/backend/db';
import { route, json } from '@3jn/backend/http';
import { requireRole } from '@3jn/backend/auth';
import { toPublicProject } from '@3jn/backend/projects';
import { audit } from '@3jn/backend/audit';

export const dynamic = 'force-dynamic';

/** Projects that can be matched with investors. */
export const GET = route(async () => {
  await requireRole('ADMIN');
  const p = schema.projects;
  const rows = await getDb()
    .select({ project: p, ownerName: schema.users.name })
    .from(p)
    .innerJoin(schema.users, eq(p.ownerId, schema.users.id))
    .where(inArray(p.status, ['LIVE', 'FUNDED']));
  return json({ projects: rows.map((r) => toPublicProject(r.project, r.ownerName)) });
});

/**
 * Notifies verified investors about live projects they have not been told
 * about yet, preferring projects in their own country.
 */
export const POST = route(async () => {
  const admin = await requireRole('ADMIN');
  const db = getDb();
  const live = await db.select().from(schema.projects).where(eq(schema.projects.status, 'LIVE'));
  const investors = await db
    .select({ id: schema.users.id, country: schema.users.country })
    .from(schema.users)
    .where(and(eq(schema.users.role, 'INVESTOR'), eq(schema.users.accountStatus, 'ACTIVE')));

  const already = await db.select({ userId: schema.notifications.userId, link: schema.notifications.link }).from(schema.notifications);
  const seen = new Set(already.map((n) => `${n.userId}|${n.link}`));

  let sent = 0;
  for (const inv of investors) {
    const ranked = [...live].sort((a, b) => Number(b.location === inv.country) - Number(a.location === inv.country)).slice(0, 3);
    for (const p of ranked) {
      const link = `/projects/${p.slug}`;
      if (seen.has(`${inv.id}|${link}`)) continue;
      await db.insert(schema.notifications).values({ userId: inv.id, title: `New opportunity: ${p.title}`, description: p.shortSummary.slice(0, 200), link });
      seen.add(`${inv.id}|${link}`);
      sent++;
    }
  }
  await audit({ actorId: admin.id, action: 'matching.run', entityType: 'system', details: { notificationsSent: sent } });
  return json({ message: `Sent ${sent} opportunity notifications to ${investors.length} investors.`, sent });
});
