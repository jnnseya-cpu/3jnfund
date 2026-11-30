import { inArray, sql } from 'drizzle-orm';
import { getDb, schema } from '@/server/db';
import { route, json } from '@/server/http';

export const dynamic = 'force-dynamic';

/** Filter options present in the live marketplace (countries, stages, counts by type). */
export const GET = route(async () => {
  const p = schema.projects;
  const rows = await getDb()
    .select({ location: p.location, stage: p.investmentStage, type: p.type, n: sql<number>`count(*)::int` })
    .from(p)
    .where(inArray(p.status, ['LIVE', 'FUNDED']))
    .groupBy(p.location, p.investmentStage, p.type);
  const uniq = (xs: string[]) => [...new Set(xs.filter(Boolean))].sort();
  return json({
    countries: uniq(rows.map((r) => r.location)),
    stages: uniq(rows.map((r) => r.stage)),
    total: rows.reduce((s, r) => s + r.n, 0),
  });
});
