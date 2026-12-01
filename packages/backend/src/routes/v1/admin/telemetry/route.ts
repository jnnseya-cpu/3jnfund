import { and, eq, gte, inArray, sql } from 'drizzle-orm';
import { getDb, schema } from '@3jn/backend/db';
import { route, json } from '@3jn/backend/http';
import { requireRole } from '@3jn/backend/auth';

export const dynamic = 'force-dynamic';

export const GET = route(async () => {
  await requireRole('ADMIN', 'COMPLIANCE_OFFICER', 'ACCOUNTING_OPERATOR', 'SUPPORT');
  const db = getDb();
  const startOfDay = new Date();
  startOfDay.setUTCHours(0, 0, 0, 0);

  const [[inv], roleCounts, [kyc], [acuToday], [acuRevenue], [projects]] = await Promise.all([
    db.select({ total: sql<number>`coalesce(sum(${schema.investments.amount}),0)::float`, count: sql<number>`count(*)::int` })
      .from(schema.investments).where(eq(schema.investments.status, 'PAID')),
    db.select({ role: schema.users.role, n: sql<number>`count(*)::int` }).from(schema.users).groupBy(schema.users.role),
    db.select({ n: sql<number>`count(*)::int` }).from(schema.kycApplications).where(eq(schema.kycApplications.status, 'SUBMITTED')),
    db.select({ n: sql<number>`coalesce(sum(${schema.aiRequests.acuCharged}),0)::int`, cost: sql<number>`coalesce(sum(${schema.aiRequests.providerCost}),0)::float` })
      .from(schema.aiRequests).where(gte(schema.aiRequests.createdAt, startOfDay)),
    db.select({ n: sql<number>`coalesce(sum(${schema.walletLedger.acuAmount}),0)::int` })
      .from(schema.walletLedger).where(eq(schema.walletLedger.type, 'PAYMENT_CREDIT')),
    db.select({
      live: sql<number>`count(*) filter (where ${schema.projects.status} = 'LIVE')::int`,
      funded: sql<number>`count(*) filter (where ${schema.projects.status} = 'FUNDED')::int`,
      pending: sql<number>`count(*) filter (where ${schema.projects.status} in ('PENDING_REVIEW','SUBMITTED'))::int`,
    }).from(schema.projects).where(and(inArray(schema.projects.status, ['LIVE', 'FUNDED', 'PENDING_REVIEW', 'SUBMITTED']))),
  ]);

  const byRole = Object.fromEntries(roleCounts.map((r) => [r.role, r.n]));
  return json({
    totalInvestmentVolume: inv.total,
    investmentCount: inv.count,
    totalUsers: roleCounts.reduce((s, r) => s + r.n, 0),
    totalInvestors: byRole.INVESTOR ?? 0,
    totalProjectOwners: byRole.PROJECT_OWNER ?? 0,
    acuRevenue: acuRevenue.n / 100,
    pendingKycCount: kyc.n,
    acuConsumedToday: acuToday.n,
    aiCostToday: acuToday.cost,
    liveProjects: projects.live,
    fundedProjects: projects.funded,
    pendingProjects: projects.pending,
  });
});
