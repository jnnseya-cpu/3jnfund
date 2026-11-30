import { eq } from 'drizzle-orm';
import { getDb, schema } from '@/server/db';
import { route, json } from '@/server/http';
import { requireRole } from '@/server/auth';
import { toPublicProject } from '@/server/projects';

export const dynamic = 'force-dynamic';

/** Funded projects awaiting payout to the founder. */
export const GET = route(async () => {
  await requireRole('ADMIN', 'ACCOUNTING_OPERATOR');
  const p = schema.projects;
  const rows = await getDb()
    .select({ project: p, ownerName: schema.users.name, stripeStatus: schema.users.stripeConnectStatus })
    .from(p)
    .innerJoin(schema.users, eq(p.ownerId, schema.users.id))
    .where(eq(p.status, 'FUNDED'));
  return json({ campaigns: rows.map((r) => ({ ...toPublicProject(r.project, r.ownerName), ownerStripeStatus: r.stripeStatus })) });
});
