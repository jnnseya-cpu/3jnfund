import { and, asc, eq, inArray } from 'drizzle-orm';
import { getDb, schema } from '@3jn/backend/db';
import { route, json } from '@3jn/backend/http';
import { requireRole } from '@3jn/backend/auth';
import { periodView, royaltyHolders } from '@3jn/backend/royalty';

/** A founder's royalty contracts with every period and what is owed. */
export const GET = route(async () => {
  const owner = await requireRole('PROJECT_OWNER');
  const db = getDb();
  const projects = await db
    .select()
    .from(schema.projects)
    .where(and(eq(schema.projects.ownerId, owner.id), eq(schema.projects.type, 'Royalty'), inArray(schema.projects.royaltyStatus, ['ACTIVE', 'COMPLETED'])));
  const out = [];
  for (const p of projects) {
    const periods = await db.select().from(schema.royaltyPeriods).where(eq(schema.royaltyPeriods.projectId, p.id)).orderBy(asc(schema.royaltyPeriods.index));
    const holders = await royaltyHolders(p.id);
    const credited = holders.reduce((s, h) => s + h.creditedMinor, 0n);
    const paidSoFar = holders.reduce((s, h) => s + h.receivedMinor, 0n);
    const ceiling = p.royaltyRepaymentCap > 0 ? (credited * BigInt(Math.round(p.royaltyRepaymentCap * 100))) / 100n : null;
    out.push({
      projectId: p.id,
      title: p.title,
      slug: p.slug,
      currency: p.currency,
      contractStatus: p.royaltyStatus,
      basis: p.royaltyPayoutBasis,
      ratePct: p.profitShareOffered,
      repaymentCap: p.royaltyRepaymentCap,
      frequency: p.royaltyPayoutFrequency,
      startAt: p.royaltyStartAt?.toISOString() ?? null,
      endAt: p.royaltyEndAt?.toISOString() ?? null,
      investors: holders.length,
      raisedMinor: credited.toString(),
      allocatedMinor: paidSoFar.toString(),
      ceilingMinor: ceiling?.toString() ?? null,
      periods: periods.map(periodView),
    });
  }
  return json({ contracts: out });
});
