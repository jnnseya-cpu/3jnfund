import { and, eq } from 'drizzle-orm';
import { getDb, schema } from '@3jn/backend/db';
import { route, json, rateLimit, ApiError } from '@3jn/backend/http';
import { requireUser } from '@3jn/backend/auth';
import { syncProviderPayment } from '@3jn/backend/payments';
import { ProviderError } from '@3jn/backend/mobile-money';

type Ctx = { params: Promise<{ id: string }> };

/** Called when the payer comes back from mobile-money checkout: re-checks the payment with the provider. */
export const POST = route<Ctx>(async (_req, { params }) => {
  const user = await requireUser();
  await rateLimit(`pp-sync:${user.id}`, 60, 60 * 60_000);
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw new ApiError(404, 'Payment not found.');
  const [row] = await getDb()
    .select()
    .from(schema.providerPayments)
    .where(and(eq(schema.providerPayments.id, id), eq(schema.providerPayments.userId, user.id)));
  if (!row) throw new ApiError(404, 'Payment not found.');
  try {
    return json({ status: await syncProviderPayment(row), kind: row.kind });
  } catch (e) {
    if (e instanceof ProviderError) return json({ status: row.status, kind: row.kind, retryLater: true });
    throw e;
  }
});
