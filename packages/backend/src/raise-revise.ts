import 'server-only';
import { and, desc, eq, isNull, lt, or, sql } from 'drizzle-orm';
import { getDb, schema } from './db';
import { ApiError } from './http';
import { isStaff } from './auth';
import { audit } from './audit';
import { adjustAcu } from './wallet';
import { latestRisks } from './risk';
import { publicTargetFor } from './projects';
import { updateDraft } from './project-create';
import { background } from './context';
import { AiNotConfiguredError } from './ai/gateway';
import { reviseRaise, RevisionPaused } from './flows/raise-autopilot';
import { fillRaiseVisuals } from './flows/raise-visuals';

/** AI credits for "Fix it with AI" (research plus a full revision of the raise). */
export const REVISE_ACU = Number(process.env.RAISE_REVISE_ACU ?? 150);

/**
 * "Fix it with AI" runs in the background: it can take a few minutes, longer than a browser waits for one request.
 * The founder's page checks on it. A run cut off by the server's 5-minute limit is started again by the next check
 * (the research is kept, so it is quicker), at most 3 times. Credits are charged once, when the revision is saved.
 */
const LEASE_MS = 295_000;
const MAX_ATTEMPTS = 3;

type Owner = { id: string; role: string; acuPaidBalance: number; acuPromoBalance: number };
type Revision = typeof schema.raiseRevisions.$inferSelect;

async function ownRaise(ownerId: string, id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw new ApiError(404, 'Raise not found.', 'NOT_FOUND');
  const [p] = await getDb().select().from(schema.projects).where(and(eq(schema.projects.id, id), eq(schema.projects.ownerId, ownerId)));
  if (!p) throw new ApiError(404, 'Raise not found.', 'NOT_FOUND');
  return p;
}

async function latest(projectId: string) {
  const [r] = await getDb().select().from(schema.raiseRevisions).where(eq(schema.raiseRevisions.projectId, projectId)).orderBy(desc(schema.raiseRevisions.createdAt)).limit(1);
  return r ?? null;
}

const PARTS = ['terms', 'story', 'forecasts', 'pitch', 'faq'];
/** A request stops starting new parts after this long, leaving time to finish the ones under way. */
const PAUSE_AFTER_MS = 60_000;

const view = (r: Revision) => ({
  id: r.id,
  status: (r.status === 'SAVING' ? 'RUNNING' : r.status) as 'RUNNING' | 'DONE' | 'FAILED',
  error: r.error,
  startedAt: r.createdAt.toISOString(),
  partsDone: PARTS.filter((k) => k in (r.progress ?? {})).length,
  partsTotal: PARTS.length,
  ...(r.result ?? {}),
});

/** Starts "Fix it with AI" (or returns the run already working on this raise). */
export async function startRevision(user: Owner, projectId: string) {
  const p = await ownRaise(user.id, projectId);
  const running = await latest(p.id);
  if (running?.status === 'RUNNING') return view(running);
  if (p.status !== 'REVISION_REQUESTED') throw new ApiError(409, 'Only a raise sent back for changes can be revised this way.', 'NOT_REVISABLE');
  const charge = isStaff(user as never) ? 0 : REVISE_ACU;
  if (charge > user.acuPaidBalance + user.acuPromoBalance) {
    throw new ApiError(402, `This needs ${charge} AI credits; you have ${user.acuPaidBalance + user.acuPromoBalance}. Please top up your wallet.`, 'INSUFFICIENT_CREDITS');
  }
  const [row] = await getDb()
    .insert(schema.raiseRevisions)
    .values({ projectId: p.id, ownerId: user.id, status: 'RUNNING', leaseUntil: new Date(Date.now() + LEASE_MS) })
    .returning();
  background(() => runRevision(row.id), 'raise-revise');
  return view(row);
}

/** Where the latest run stands; carries on one the server cut off. */
export async function revisionStatus(ownerId: string, projectId: string) {
  const p = await ownRaise(ownerId, projectId);
  let r = await latest(p.id);
  if (!r) return null;
  // Saving takes seconds; one still "saving" after 5 minutes was cut off before it finished.
  if (r.status === 'SAVING' && Date.now() - r.updatedAt.getTime() > LEASE_MS) {
    [r] = await getDb().update(schema.raiseRevisions).set({ status: 'FAILED', error: 'The revision could not be saved. Please check your raise and try again.', updatedAt: new Date() }).where(eq(schema.raiseRevisions.id, r.id)).returning();
  }
  if (r.status === 'RUNNING' && (!r.leaseUntil || r.leaseUntil < new Date())) {
    if (r.attempts >= MAX_ATTEMPTS) {
      [r] = await getDb()
        .update(schema.raiseRevisions)
        .set({ status: 'FAILED', error: 'The AI could not finish revising your raise in time. You have not been charged; please try again.', leaseUntil: null, updatedAt: new Date() })
        .where(eq(schema.raiseRevisions.id, r.id))
        .returning();
    } else {
      const now = new Date();
      const [claimed] = await getDb()
        .update(schema.raiseRevisions)
        .set({ attempts: r.attempts + 1, leaseUntil: new Date(now.getTime() + LEASE_MS), updatedAt: now })
        .where(and(eq(schema.raiseRevisions.id, r.id), eq(schema.raiseRevisions.status, 'RUNNING'), or(isNull(schema.raiseRevisions.leaseUntil), lt(schema.raiseRevisions.leaseUntil, now))))
        .returning();
      if (claimed) {
        r = claimed;
        const id = claimed.id;
        background(() => runRevision(id), 'raise-revise');
      }
    }
  }
  return view(r);
}

async function finish(id: string, patch: Partial<typeof schema.raiseRevisions.$inferInsert>) {
  await getDb().update(schema.raiseRevisions).set({ ...patch, leaseUntil: null, updatedAt: new Date() }).where(eq(schema.raiseRevisions.id, id));
}

/** The revision itself: the AI rewrites the raise to answer the feedback and saves it as the founder's draft. */
export async function runRevision(id: string) {
  const db = getDb();
  const [run] = await db.select().from(schema.raiseRevisions).where(eq(schema.raiseRevisions.id, id));
  if (!run || run.status !== 'RUNNING') return;
  const [p] = await db.select().from(schema.projects).where(eq(schema.projects.id, run.projectId));
  const [user] = await db.select().from(schema.users).where(eq(schema.users.id, run.ownerId));
  if (!p || !user) return finish(id, { status: 'FAILED', error: 'Raise not found.' });

  const [review] = await db
    .select({ output: schema.agentRuns.output })
    .from(schema.agentRuns)
    .where(and(eq(schema.agentRuns.subjectId, p.id), eq(schema.agentRuns.agent, 'listing-review')))
    .orderBy(desc(schema.agentRuns.createdAt))
    .limit(1);
  const risk = (await latestRisks([p.id], true)).get(p.id);
  const issues = ((review?.output as { issues?: { field: string; severity: string; problem: string; fix: string }[] } | null)?.issues ?? []).slice(0, 30);
  // What the AI may read: the raise itself, never account or payment details.
  const { ownerId: _o, raisedAmount: _r, investorCount: _i, seo: _s, ...listing } = p;

  const started = Date.now();
  let revised: Awaited<ReturnType<typeof reviseRaise>>;
  try {
    revised = await reviseRaise({
      project: listing,
      feedback: {
        reviewerNote: p.reviewNotes ?? '',
        reviewIssues: issues,
        keyRisks: (risk?.keyRisks ?? []).slice(0, 10),
        questions: (risk?.questionsForFounder ?? []).slice(0, 10),
      },
    }, {
      done: run.progress ?? {},
      // Each part is kept as soon as it is written; making progress resets the count of cut-off attempts.
      keep: async (name, output) => {
        await db
          .update(schema.raiseRevisions)
          .set({ progress: sql`${schema.raiseRevisions.progress} || ${JSON.stringify({ [name]: output })}::jsonb`, attempts: 1, updatedAt: new Date() })
          .where(and(eq(schema.raiseRevisions.id, id), eq(schema.raiseRevisions.status, 'RUNNING')));
      },
      pause: () => Date.now() - started > PAUSE_AFTER_MS,
    });
  } catch (e) {
    if (e instanceof RevisionPaused) {
      // Hand over to the next request (the founder's page asks every few seconds); the parts written are kept.
      await db.update(schema.raiseRevisions).set({ leaseUntil: null, updatedAt: new Date() }).where(and(eq(schema.raiseRevisions.id, id), eq(schema.raiseRevisions.status, 'RUNNING')));
      return;
    }
    const message = e instanceof AiNotConfiguredError ? 'AI features are not configured yet.' : 'The AI could not revise your raise. You have not been charged; please try again.';
    if (!(e instanceof AiNotConfiguredError)) console.error('[revise]', e instanceof Error ? e.message : e);
    return finish(id, { status: 'FAILED', error: message });
  }

  // Only one request may save this run (a cut-off run may have been started again meanwhile).
  const [won] = await db
    .update(schema.raiseRevisions)
    .set({ status: 'SAVING', updatedAt: new Date() })
    .where(and(eq(schema.raiseRevisions.id, id), eq(schema.raiseRevisions.status, 'RUNNING')))
    .returning({ id: schema.raiseRevisions.id });
  if (!won) return;

  const { changes, founderToDo, successThresholdPct: _pct, fundingType, minimumFundingThreshold, ...fields } = revised;
  const target = publicTargetFor(revised.fundingRequestAmount);
  const charge = isStaff(user) ? 0 : REVISE_ACU;
  try {
    await updateDraft(user.id, p.id, {
      ...fields,
      fundingType,
      type: fundingType,
      // The AI gives the success threshold as a % of the target; the raise stores the amount.
      minimumFundingThreshold: Math.ceil((target * minimumFundingThreshold) / 100),
    } as never);
    if (charge > 0) await adjustAcu({ userId: user.id, amount: -charge, type: 'AI_DEBIT', note: 'RAISE_REVISE' });
  } catch (e) {
    console.error('[revise] could not save', e instanceof Error ? e.message : e);
    return finish(id, { status: 'FAILED', error: 'The revision could not be saved. You have not been charged; please try again.' });
  }
  await audit({ actorId: user.id, action: 'raise.revised_with_ai', entityType: 'project', entityId: p.id, details: { changes: changes.length, toDo: founderToDo.length, credits: charge } });
  // The charts are redrawn from the revised texts (the costing of the whole business stays).
  await fillRaiseVisuals(p.id, { redraw: true }).catch(() => undefined);
  await finish(id, { status: 'DONE', result: { changes, founderToDo, creditsCharged: charge } });
}
