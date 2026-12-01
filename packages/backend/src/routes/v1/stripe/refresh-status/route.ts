import { eq } from 'drizzle-orm';
import { getDb, schema } from '@3jn/backend/db';
import { route, json } from '@3jn/backend/http';
import { requireUser } from '@3jn/backend/auth';
import { getStripe, isStripeConfigured } from '@3jn/backend/stripe';

export const dynamic = 'force-dynamic';

export const GET = route(async () => {
  const user = await requireUser();
  if (!user.stripeAccountId || !isStripeConfigured()) {
    return json({ accountId: user.stripeAccountId, status: user.stripeConnectStatus });
  }
  const a = await getStripe().accounts.retrieve(user.stripeAccountId);
  const status = a.charges_enabled && a.payouts_enabled ? 'COMPLETED' : 'PENDING';
  if (status !== user.stripeConnectStatus) {
    await getDb().update(schema.users).set({ stripeConnectStatus: status }).where(eq(schema.users.id, user.id));
  }
  return json({ accountId: a.id, status, chargesEnabled: a.charges_enabled, payoutsEnabled: a.payouts_enabled });
});
