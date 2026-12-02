import { BASE_CURRENCY } from '@3jn/shared/currency';
import { and, desc, eq, inArray, notInArray, sql } from 'drizzle-orm';
import { investorRoyaltySummary } from '@3jn/backend/royalty';
import { getDb, schema } from '@3jn/backend/db';
import { route, json } from '@3jn/backend/http';
import { requireUser } from '@3jn/backend/auth';
import { latestRisks } from '@3jn/backend/risk';
import { sectorOf } from '@3jn/backend/marketplace';
import { SECTOR_FILTERS } from '@3jn/shared/project-options';
import { toPublicProject } from '@3jn/backend/projects';

export const dynamic = 'force-dynamic';

/** Everything the investor overview shows, computed from the investor's real holdings. */
export const GET = route(async () => {
  const user = await requireUser();
  const db = getDb();
  const i = schema.investments;
  const p = schema.projects;
  const rows = await db
    .select({ inv: i, project: p })
    .from(i)
    .innerJoin(p, eq(i.projectId, p.id))
    .where(and(eq(i.investorId, user.id), inArray(i.status, ['PAID', 'HELD', 'REFUNDED'])))
    .orderBy(desc(i.createdAt));

  const active = rows.filter((r) => r.inv.status !== 'REFUNDED');
  const risks = await latestRisks([...new Set(rows.map((r) => r.project.id))]);
  const sum = (xs: typeof rows, f: (r: (typeof rows)[number]) => number) => xs.reduce((s, r) => s + f(r), 0);

  const group = (key: (r: (typeof rows)[number]) => string) => {
    const m = new Map<string, number>();
    for (const r of active) m.set(key(r), (m.get(key(r)) ?? 0) + r.inv.amount);
    return m;
  };
  const byType = group((r) => r.project.type);
  const bySector = group((r) => sectorOf(r.project.category));
  const byRisk = group((r) => risks.get(r.project.id)?.level ?? 'UNRATED');

  // Cumulative amount invested, month by month.
  const months = new Map<string, number>();
  for (const r of [...active].reverse()) {
    const k = r.inv.createdAt.toISOString().slice(0, 7);
    months.set(k, (months.get(k) ?? 0) + r.inv.amount);
  }
  let running = 0;
  const timeline = [...months.entries()].sort().map(([month, amount]) => ({ month, amount, cumulative: (running += amount) }));

  // Suggestions: live deals not yet backed, same country first.
  const owned = [...new Set(active.map((r) => r.project.id))];
  const sugg = await db
    .select({ project: p, ownerName: schema.users.name })
    .from(p)
    .innerJoin(schema.users, eq(p.ownerId, schema.users.id))
    .where(and(eq(p.status, 'LIVE'), owned.length ? notInArray(p.id, owned) : sql`true`))
    .orderBy(sql`${p.location} = ${user.country ?? ''} desc`, desc(sql`${p.raisedAmount}::float / greatest(${p.fundingTarget},1)`))
    .limit(3);
  const suggRisk = await latestRisks(sugg.map((s) => s.project.id));

  const royalties = await investorRoyaltySummary(user.id);
  return json({
    royalties,
    currency: BASE_CURRENCY,
    totals: {
      invested: sum(active, (r) => r.inv.amount),
      feesPaid: sum(active, (r) => r.inv.processingFee),
      holdings: new Set(active.map((r) => r.project.id)).size,
      liveRaises: new Set(active.filter((r) => r.project.status === 'LIVE').map((r) => r.project.id)).size,
      fundedRaises: new Set(active.filter((r) => r.project.outcome === 'SUCCESS' || r.project.status === 'FUNDED').map((r) => r.project.id)).size,
      refunded: sum(rows.filter((r) => r.inv.status === 'REFUNDED'), (r) => r.inv.amount + r.inv.processingFee),
      aiCredits: user.acuPaidBalance + user.acuPromoBalance,
    },
    byType: [...byType.entries()].map(([key, amount]) => ({ key, amount })),
    bySector: [...bySector.entries()].map(([key, amount]) => ({ key, label: SECTOR_FILTERS.find((s) => s.value === key)?.label ?? 'Other', amount })).sort((a, b) => b.amount - a.amount),
    byRisk: [...byRisk.entries()].map(([level, amount]) => ({ level, amount })),
    timeline,
    holdings: rows.map((r) => ({
      id: r.inv.id,
      projectTitle: r.project.title,
      slug: r.project.slug,
      imageUrl: r.project.imageUrl,
      type: r.project.type,
      amount: r.inv.amount,
      fee: r.inv.processingFee,
      equityPct: r.inv.equityPercentage,
      status: r.inv.status,
      projectStatus: r.project.status,
      outcome: r.project.outcome,
      fundedPct: r.project.fundingTarget ? Math.round((r.project.raisedAmount / r.project.fundingTarget) * 100) : 0,
      risk: risks.get(r.project.id) ?? null,
      readiness: r.project.aiReadinessScore,
      date: r.inv.createdAt.toISOString(),
    })),
    suggestions: sugg.map((s) => ({ ...toPublicProject(s.project, s.ownerName), risk: suggRisk.get(s.project.id) })),
  });
});
