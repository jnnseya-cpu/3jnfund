import { isNotNull, or, eq } from 'drizzle-orm';
import { getDb, schema } from '@3jn/backend/db';
import { route, json } from '@3jn/backend/http';
import { requireRole } from '@3jn/backend/auth';
import { isStripeConfigured } from '@3jn/backend/stripe';

export const dynamic = 'force-dynamic';

export const GET = route(async () => {
  await requireRole('ADMIN', 'ACCOUNTING_OPERATOR');
  const u = schema.users;
  const rows = await getDb()
    .select({ id: u.id, name: u.name, email: u.email, accountId: u.stripeAccountId, status: u.stripeConnectStatus })
    .from(u)
    .where(or(isNotNull(u.stripeAccountId), eq(u.role, 'PROJECT_OWNER')));
  return json({ stripeConfigured: isStripeConfigured(), accounts: rows });
});
