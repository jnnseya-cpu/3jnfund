import { desc, eq } from 'drizzle-orm';
import { getDb, schema } from '@3jn/backend/db';
import { route, json } from '@3jn/backend/http';
import { requireRole } from '@3jn/backend/auth';

export const dynamic = 'force-dynamic';

/** Mobile-money payments a person must refund (KODA payments of raises that failed). */
export const GET = route(async () => {
  await requireRole('ADMIN', 'SUPER_ADMIN', 'ACCOUNTING_OPERATOR');
  const pp = schema.providerPayments;
  const rows = await getDb()
    .select({ p: pp, name: schema.users.name, email: schema.users.email, phone: schema.users.phone })
    .from(pp)
    .leftJoin(schema.users, eq(pp.userId, schema.users.id))
    .where(eq(pp.status, 'REFUND_MANUAL'))
    .orderBy(desc(pp.updatedAt));
  return json({
    refunds: rows.map((r) => ({
      id: r.p.id,
      provider: r.p.provider,
      intentId: r.p.intentId,
      kind: r.p.kind,
      refId: r.p.refId,
      amountMinor: r.p.amountMinor,
      currency: r.p.currency,
      payer: { name: r.name, email: r.email, phone: r.phone },
      since: r.p.updatedAt.toISOString(),
    })),
  });
});
