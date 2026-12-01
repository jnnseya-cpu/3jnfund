import { desc } from 'drizzle-orm';
import { getDb, schema } from '@3jn/backend/db';
import { route, json } from '@3jn/backend/http';
import { requireRole } from '@3jn/backend/auth';

export const dynamic = 'force-dynamic';

export const GET = route(async () => {
  await requireRole('ADMIN', 'ACCOUNTING_OPERATOR');
  const rows = await getDb().select().from(schema.aiRequests).orderBy(desc(schema.aiRequests.createdAt)).limit(500);
  return json({
    requests: rows.map((r) => ({
      id: r.id,
      userId: r.userId,
      feature: r.feature,
      status: r.status,
      model: r.model,
      inputTokens: r.inputTokens,
      outputTokens: r.outputTokens,
      providerCost: r.providerCost,
      acuCharged: r.acuCharged,
      createdAt: r.createdAt.toISOString(),
    })),
  });
});
