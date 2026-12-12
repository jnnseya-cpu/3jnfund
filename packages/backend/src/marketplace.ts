import { BASE_CURRENCY } from '@3jn/shared/currency';
import 'server-only';
import type { MarketplaceStats } from '@3jn/shared/marketplace';
import { z } from 'zod';
import { and, asc, desc, eq, ilike, inArray, or, sql, type SQL } from 'drizzle-orm';
import { getDb, schema } from './db';
import { toPublicProject, listedPublicly } from './projects';
import { SECTOR_FILTERS, DEAL_TYPES, categoryMatches } from '@3jn/shared/project-options';
import { latestRisks } from './risk';

export const listQuery = z.object({
  q: z.string().trim().max(100).optional(),
  sector: z.string().max(40).optional(),
  stage: z.string().max(80).optional(),
  type: z.enum(['Equity', 'Royalty']).optional(),
  country: z.string().max(120).optional(),
  status: z.enum(['LIVE', 'FUNDED', 'all']).optional(),
  risk: z.enum(['LOWER', 'MODERATE', 'HIGH', 'VERY_HIGH']).optional(),
  sort: z.enum(['newest', 'most_funded', 'closing_soon', 'target_high', 'target_low']).default('newest'),
  limit: z.coerce.number().int().min(1).max(100).default(60),
});
export type ListQuery = z.input<typeof listQuery>;
export type PublicProject = ReturnType<typeof toPublicProject> & { risk?: Awaited<ReturnType<typeof latestRisks>> extends Map<string, infer R> ? R : never };

export async function listProjects(input: ListQuery = {}): Promise<PublicProject[]> {
  const f = listQuery.parse(input);
  const p = schema.projects;
  const where: SQL[] = [f.status === 'LIVE' || f.status === 'FUNDED' ? eq(p.status, f.status) : inArray(p.status, ['LIVE', 'FUNDED']), listedPublicly()];
  if (f.type) where.push(eq(p.type, f.type));
  if (f.stage) where.push(eq(p.investmentStage, f.stage));
  if (f.country) where.push(eq(p.location, f.country));
  if (f.q) {
    const like = `%${f.q.replace(/[%_\\]/g, '\\$&')}%`;
    where.push(or(ilike(p.title, like), ilike(p.shortSummary, like), ilike(p.category, like), ilike(p.location, like))!);
  }
  if (f.risk) {
    where.push(sql`(select r.level from risk_assessments r where r.project_id = ${p.id} order by r.created_at desc limit 1) = ${f.risk}`);
  }
  if (f.sector) {
    const sector = SECTOR_FILTERS.find((s) => s.value === f.sector);
    // Postgres regex: keyword at the start of a word (matches categoryMatches()).
    if (sector) where.push(or(...sector.match.map((m) => sql`${p.category} ~* ${'(^|[^a-z])' + m.replace(/[^a-z0-9-]/gi, '')}`))!);
  }
  const order = {
    newest: [desc(p.launchedAt), desc(p.createdAt)],
    most_funded: [desc(sql`${p.raisedAmount}::float / greatest(${p.fundingTarget}, 1)`)],
    closing_soon: [sql`${p.status} = 'FUNDED'`, asc(p.endDate)],
    target_high: [desc(p.fundingTarget)],
    target_low: [asc(p.fundingTarget)],
  }[f.sort];

  const rows = await getDb()
    .select({ project: p, ownerName: schema.users.name })
    .from(p)
    .innerJoin(schema.users, eq(p.ownerId, schema.users.id))
    .where(and(...where))
    .orderBy(...order)
    .limit(f.limit);
  const risks = await latestRisks(rows.map((r) => r.project.id));
  // Reviewer notes stay off public lists (the founder sees them on their dashboard).
  return rows.map((r) => ({ ...toPublicProject(r.project, r.ownerName), reviewNotes: undefined, risk: risks.get(r.project.id) }));
}

export function sectorOf(category: string) {
  return SECTOR_FILTERS.find((s) => s.match.some((m) => categoryMatches(category, m)))?.value ?? 'other';
}

/** Aggregate figures for the public marketplace, computed from live data. */
export async function marketplaceStats(): Promise<MarketplaceStats> {
  const p = schema.projects;
  const rows = await getDb()
    .select({ id: p.id, category: p.category, type: p.type, stage: p.investmentStage, location: p.location, status: p.status, raised: p.raisedAmount, target: p.fundingTarget, investors: p.investorCount, currency: p.currency })
    .from(p)
    .where(and(inArray(p.status, ['LIVE', 'FUNDED']), listedPublicly()));

  const sum = <T>(xs: T[], f: (x: T) => number) => xs.reduce((s, x) => s + f(x), 0);
  const group = <K extends string>(key: (r: (typeof rows)[number]) => K) => {
    const m = new Map<K, { raised: number; count: number }>();
    for (const r of rows) {
      const k = key(r);
      const g = m.get(k) ?? { raised: 0, count: 0 };
      g.raised += r.raised;
      g.count += 1;
      m.set(k, g);
    }
    return m;
  };

  const bySector = group((r) => sectorOf(r.category));
  const byType = group((r) => r.type);
  const byStage = group((r) => r.stage || 'Unspecified');

  const riskRows = await getDb().execute<{ level: string; n: number }>(sql`
    select ra.level, count(*)::int as n from projects p
    join lateral (select level from risk_assessments r where r.project_id = p.id order by created_at desc limit 1) ra on true
    where p.status in ('LIVE','FUNDED') and p.withdrawn_at is null and p.hidden_at is null group by ra.level`);
  const byRisk = (['LOWER', 'MODERATE', 'HIGH', 'VERY_HIGH'] as const).map((k) => ({ key: k, count: riskRows.rows.find((r) => r.level === k)?.n ?? 0 }));

  return {
    byRisk,
    currency: BASE_CURRENCY,
    totalRaised: sum(rows, (r) => r.raised),
    totalTarget: sum(rows, (r) => r.target),
    liveCount: rows.filter((r) => r.status === 'LIVE').length,
    fundedCount: rows.filter((r) => r.status === 'FUNDED').length,
    investorCount: sum(rows, (r) => r.investors),
    countryCount: new Set(rows.map((r) => r.location).filter(Boolean)).size,
    bySector: (
      [
        ...SECTOR_FILTERS.map((s) => ({ key: s.value as string, label: s.label as string, ...(bySector.get(s.value) ?? { raised: 0, count: 0 }) })),
        { key: 'other', label: 'Other', ...(bySector.get('other') ?? { raised: 0, count: 0 }) },
      ] as { key: string; label: string; raised: number; count: number }[]
    )
      .filter((s) => s.count > 0)
      .sort((a, b) => b.raised - a.raised),
    byType: DEAL_TYPES.map((d) => ({ key: d.value, label: d.label, ...(byType.get(d.value) ?? { raised: 0, count: 0 }) })),
    byStage: [...byStage.entries()].map(([k, v]) => ({ key: k, label: k, ...v })).sort((a, b) => b.raised - a.raised),
  };
}
export type { MarketplaceStats };

export async function marketplaceFacets() {
  const p = schema.projects;
  const rows = await getDb()
    .select({ location: p.location, stage: p.investmentStage })
    .from(p)
    .where(and(inArray(p.status, ['LIVE', 'FUNDED']), listedPublicly()));
  const uniq = (xs: string[]) => [...new Set(xs.filter(Boolean))].sort();
  return { countries: uniq(rows.map((r) => r.location)), stages: uniq(rows.map((r) => r.stage)) };
}
