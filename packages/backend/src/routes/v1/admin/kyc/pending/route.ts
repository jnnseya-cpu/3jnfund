import { and, asc, desc, eq, inArray, ne } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { getDb, schema } from '@3jn/backend/db';
import { route, json } from '@3jn/backend/http';
import { requireRole } from '@3jn/backend/auth';
import { toPublicKyc } from '@3jn/backend/kyc';
import { plaidEnabled } from '@3jn/backend/plaid';
import { toPublicBankLink } from '@3jn/backend/bank';

export const dynamic = 'force-dynamic';

type Verdict = {
  recommendation?: 'APPROVE' | 'REJECT' | 'ESCALATE';
  confidence?: number;
  checks?: { check: string; result: 'pass' | 'fail' | 'unclear'; detail: string }[];
  riskFlags?: string[];
  summary?: string;
  messageToApplicant?: string;
};

/**
 * Identity applications for staff, with the AI compliance agent's verdict on each.
 * ?view=waiting (default): applications waiting for a decision, oldest first.
 * ?view=decided: the 100 most recent decisions, with who decided (the AI agent or a person) and why.
 */
export const GET = route(async (req) => {
  await requireRole('ADMIN', 'COMPLIANCE_OFFICER');
  const db = getDb();
  const decided = new URL(req.url).searchParams.get('view') === 'decided';
  const reviewer = alias(schema.users, 'reviewer');
  const k = schema.kycApplications;
  const rows = await db
    .select({ k, role: schema.users.role, email: schema.users.email, name: schema.users.name, reviewerName: reviewer.name })
    .from(k)
    .innerJoin(schema.users, eq(k.userId, schema.users.id))
    .leftJoin(reviewer, eq(k.reviewedBy, reviewer.id))
    .where(decided ? inArray(k.status, ['APPROVED', 'REJECTED']) : eq(k.status, 'SUBMITTED'))
    .orderBy(decided ? desc(k.reviewedAt) : asc(k.createdAt))
    .limit(decided ? 100 : 500);

  // The latest AI compliance review of each application.
  const ids = rows.map((r) => r.k.id);
  const runs = ids.length
    ? await db
        .select()
        .from(schema.agentRuns)
        .where(and(eq(schema.agentRuns.agent, 'kyc-compliance'), inArray(schema.agentRuns.subjectId, ids)))
        .orderBy(desc(schema.agentRuns.createdAt))
    : [];
  const latestRun = new Map<string, (typeof runs)[number]>();
  for (const r of runs) if (r.subjectId && !latestRun.has(r.subjectId)) latestRun.set(r.subjectId, r);

  // With Plaid on, staff also see each applicant's linked banks and whether the holder name matched.
  const links =
    plaidEnabled() && rows.length
      ? await db
          .select()
          .from(schema.bankLinks)
          .where(and(inArray(schema.bankLinks.userId, rows.map((r) => r.k.userId)), ne(schema.bankLinks.status, 'REVOKED')))
      : [];

  return json({
    applications: rows.map((r) => {
      const run = latestRun.get(r.k.id);
      // A review cut off by the server's time limit stays RUNNING: after 10 minutes, report it as not finished.
      const stuck = run?.status === 'RUNNING' && Date.now() - run.createdAt.getTime() > 10 * 60_000;
      const v = (run?.output ?? null) as Verdict | null;
      return {
        ...toPublicKyc(r.k, r),
        // Who decided: a named staff member, or the AI agent (decisions it applied itself have no reviewer).
        decidedBy: r.k.status === 'SUBMITTED' ? null : r.reviewerName ?? (r.k.adminNotes?.startsWith('AI review') || run?.status === 'APPLIED' ? 'AI agent' : 'Staff'),
        ai: run
          ? {
              runId: run.id,
              status: stuck ? 'FAILED' : run.status,
              recommendation: v?.recommendation ?? null,
              confidence: v?.confidence ?? null,
              summary: v?.summary ?? null,
              checks: v?.checks ?? [],
              riskFlags: v?.riskFlags ?? [],
              messageToApplicant: v?.messageToApplicant ?? null,
              error: stuck ? 'did not finish in time' : run.error,
              at: run.createdAt.toISOString(),
            }
          : null,
        bankLinks: links.filter((l) => l.userId === r.k.userId).map(toPublicBankLink),
      };
    }),
  });
});
