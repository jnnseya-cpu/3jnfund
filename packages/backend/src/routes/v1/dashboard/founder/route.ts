import { and, asc, desc, eq, inArray, isNull, sql } from 'drizzle-orm';
import { getDb, schema } from '@3jn/backend/db';
import { route, json } from '@3jn/backend/http';
import { requireUser } from '@3jn/backend/auth';
import { latestRisks } from '@3jn/backend/risk';
import { toPublicProject } from '@3jn/backend/projects';
import { payoutSplit } from '@3jn/backend/lifecycle';
import { shareSource, type ChannelStat } from '@3jn/shared/promotion';

export const dynamic = 'force-dynamic';

/** Visitors, investors and money per share channel for one raise, best first. */
function channelStats(projectId: string, visits: { projectId: string; source: string; visits: number }[], investments: { projectId: string; amount: number; investorId: string; source: string | null }[]): ChannelStat[] {
  const out = new Map<string, ChannelStat & { people: Set<string> }>();
  const get = (source: string) => {
    const s = shareSource(source);
    let row = out.get(s);
    if (!row) out.set(s, (row = { source: s, visits: 0, investors: 0, amount: 0, people: new Set() }));
    return row;
  };
  for (const v of visits) if (v.projectId === projectId) get(v.source).visits += v.visits;
  for (const i of investments) {
    if (i.projectId !== projectId) continue;
    const row = get(i.source ?? 'direct');
    row.amount += i.amount;
    row.people.add(i.investorId);
  }
  return [...out.values()]
    .map(({ people, ...r }) => ({ ...r, investors: people.size }))
    .sort((a, b) => b.amount - a.amount || b.visits - a.visits);
}

/** The founder's raises with daily funding progress, risk, review notes and payouts. */
export const GET = route(async () => {
  const user = await requireUser();
  const db = getDb();
  const projects = await db.select().from(schema.projects).where(and(eq(schema.projects.ownerId, user.id), isNull(schema.projects.withdrawnAt))).orderBy(desc(schema.projects.createdAt));
  const ids = projects.map((p) => p.id);
  const [risks, investments, payouts, runs, visits] = await Promise.all([
    latestRisks(ids, true),
    ids.length
      ? db.select({ projectId: schema.investments.projectId, amount: schema.investments.amount, at: schema.investments.createdAt, investorId: schema.investments.investorId, source: schema.investments.source }).from(schema.investments).where(and(inArray(schema.investments.projectId, ids), inArray(schema.investments.status, ['PAID', 'HELD']))).orderBy(asc(schema.investments.createdAt))
      : Promise.resolve([]),
    ids.length ? db.select().from(schema.payouts).where(inArray(schema.payouts.projectId, ids)) : Promise.resolve([]),
    ids.length
      ? db.select({ subjectId: schema.agentRuns.subjectId, agent: schema.agentRuns.agent, status: schema.agentRuns.status, output: schema.agentRuns.output, createdAt: schema.agentRuns.createdAt }).from(schema.agentRuns).where(and(inArray(schema.agentRuns.subjectId, ids), eq(schema.agentRuns.agent, 'listing-review'))).orderBy(desc(schema.agentRuns.createdAt))
      : Promise.resolve([]),
    ids.length
      ? db.select({ projectId: schema.raiseVisits.projectId, source: schema.raiseVisits.source, visits: sql<number>`sum(${schema.raiseVisits.visits})::int` }).from(schema.raiseVisits).where(inArray(schema.raiseVisits.projectId, ids)).groupBy(schema.raiseVisits.projectId, schema.raiseVisits.source)
      : Promise.resolve([]),
  ]);

  const [[docs], [sign]] = await Promise.all([
    db.select({ n: sql<number>`count(*)::int` }).from(schema.documentRequests).where(and(eq(schema.documentRequests.userId, user.id), inArray(schema.documentRequests.status, ['REQUESTED', 'REJECTED']))),
    db.select({ n: sql<number>`count(*)::int` }).from(schema.agreements).where(and(eq(schema.agreements.partyId, user.id), eq(schema.agreements.status, 'PENDING_SIGNATURE'))),
  ]);

  return json({
    documentsToUpload: docs.n,
    agreementsToSign: sign.n,
    projects: projects.map((p) => {
      // Daily cumulative amount raised from real, paid investments.
      const series: { day: string; cumulative: number }[] = [];
      let running = 0;
      for (const inv of investments.filter((x) => x.projectId === p.id)) {
        running += inv.amount;
        const day = inv.at.toISOString().slice(0, 10);
        const last = series[series.length - 1];
        if (last?.day === day) last.cumulative = running;
        else series.push({ day, cumulative: running });
      }
      const payout = payouts.find((x) => x.projectId === p.id);
      const review = runs.find((r) => r.subjectId === p.id)?.output as { issues?: unknown[]; readinessScore?: number; summary?: string } | undefined;
      return {
        ...toPublicProject(p, user.name),
        outcome: p.outcome,
        reviewNotes: p.reviewNotes,
        readiness: p.readiness ?? null,
        risk: risks.get(p.id),
        series,
        expectedPayout: payoutSplit(p.raisedAmount),
        payout: payout ? { status: payout.status, netAmount: payout.netAmount, successFee: payout.successFee, paidAt: payout.paidAt?.toISOString() ?? null } : null,
        channels: channelStats(p.id, visits, investments),
        aiReview: review ? { readinessScore: review.readinessScore ?? null, summary: review.summary ?? '', issues: review.issues ?? [] } : null,
      };
    }),
    payoutAccount: user.stripeConnectStatus,
    identity: user.kycStatus,
  });
});
