import { desc, eq } from 'drizzle-orm';
import { getDb, schema } from '@3jn/backend/db';
import { route, json } from '@3jn/backend/http';
import { requireUser } from '@3jn/backend/auth';

export const dynamic = 'force-dynamic';

/** AI credit balance and the last 100 ledger entries. */
export const GET = route(async () => {
  const user = await requireUser();
  const rows = await getDb()
    .select()
    .from(schema.walletLedger)
    .where(eq(schema.walletLedger.userId, user.id))
    .orderBy(desc(schema.walletLedger.createdAt))
    .limit(100);
  return json({
    balance: { total: user.acuPaidBalance + user.acuPromoBalance, paid: user.acuPaidBalance, promo: user.acuPromoBalance },
    ledger: rows.map((r) => ({
      ledgerId: r.id,
      uid: r.userId,
      type: r.type,
      acuAmount: r.acuAmount,
      balanceAfter: r.balanceAfter,
      note: r.note,
      createdAt: r.createdAt.toISOString(),
    })),
  });
});
