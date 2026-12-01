import { and, eq, gte, sql } from 'drizzle-orm';
import { getDb, schema } from '@3jn/backend/db';
import { route, json } from '@3jn/backend/http';
import { requireRole } from '@3jn/backend/auth';

export const dynamic = 'force-dynamic';

/** Platform analytics for staff: 30-day activity, revenue, pipeline and queues. */
export const GET = route(async () => {
  await requireRole('ADMIN', 'COMPLIANCE_OFFICER', 'SUPPORT', 'ACCOUNTING_OPERATOR');
  const db = getDb();
  const since = new Date(Date.now() - 30 * 86400_000);
  const day = (col: unknown) => sql<string>`to_char(date_trunc('day', ${col}), 'YYYY-MM-DD')`;

  const [inv, signups, statuses, kyc, fees, successFees, aiSales, agentWork] = await Promise.all([
    db.select({ day: day(schema.investments.createdAt), volume: sql<number>`sum(${schema.investments.amount})::float`, n: sql<number>`count(*)::int` }).from(schema.investments).where(and(eq(schema.investments.status, 'PAID'), gte(schema.investments.createdAt, since))).groupBy(sql`1`),
    db.select({ day: day(schema.users.createdAt), n: sql<number>`count(*)::int` }).from(schema.users).where(gte(schema.users.createdAt, since)).groupBy(sql`1`),
    db.select({ status: schema.projects.status, n: sql<number>`count(*)::int` }).from(schema.projects).groupBy(schema.projects.status),
    db.select({ status: schema.kycApplications.status, n: sql<number>`count(*)::int` }).from(schema.kycApplications).groupBy(schema.kycApplications.status),
    db.select({ v: sql<number>`coalesce(sum(${schema.investments.processingFee}),0)::float` }).from(schema.investments).where(eq(schema.investments.status, 'PAID')),
    db.select({ v: sql<number>`coalesce(sum(${schema.payouts.successFee}),0)::float` }).from(schema.payouts).where(eq(schema.payouts.status, 'PAID')),
    db.select({ acu: sql<number>`coalesce(sum(${schema.walletLedger.acuAmount}),0)::float` }).from(schema.walletLedger).where(eq(schema.walletLedger.type, 'PAYMENT_CREDIT')),
    db.select({ agent: schema.agentRuns.agent, n: sql<number>`count(*)::int`, applied: sql<number>`count(*) filter (where ${schema.agentRuns.status} = 'APPLIED')::int` }).from(schema.agentRuns).where(gte(schema.agentRuns.createdAt, since)).groupBy(schema.agentRuns.agent),
  ]);

  const days: string[] = [];
  for (let d = 29; d >= 0; d--) days.push(new Date(Date.now() - d * 86400_000).toISOString().slice(0, 10));
  return json({
    series: days.map((d) => ({ day: d, volume: inv.find((x) => x.day === d)?.volume ?? 0, investments: inv.find((x) => x.day === d)?.n ?? 0, signups: signups.find((x) => x.day === d)?.n ?? 0 })),
    projectsByStatus: statuses,
    kyc: kyc,
    revenue: {
      processingFees: fees[0].v,
      successFees: successFees[0].v,
      // Approximate: £1 buys about 100 credits (larger packages include bonus credits).
      aiCreditSales: Math.round(aiSales[0].acu / 100),
    },
    agentWork,
  });
});
