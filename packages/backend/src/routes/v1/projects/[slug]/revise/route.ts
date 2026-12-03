import { and, desc, eq } from 'drizzle-orm';
import { getDb, schema } from '@3jn/backend/db';
import { route, json, rateLimit, ApiError } from '@3jn/backend/http';
import { requireUser, isStaff } from '@3jn/backend/auth';
import { audit } from '@3jn/backend/audit';
import { adjustAcu } from '@3jn/backend/wallet';
import { latestRisks } from '@3jn/backend/risk';
import { publicTargetFor } from '@3jn/backend/projects';
import { updateDraft } from '@3jn/backend/project-create';
import { AiNotConfiguredError } from '@3jn/backend/ai/gateway';
import { reviseRaise } from '@3jn/backend/flows/raise-autopilot';

export const dynamic = 'force-dynamic';
export const maxDuration = 300;

/** AI credits for "Fix it with AI" (research plus a full revision of the raise). */
export const REVISE_ACU = Number(process.env.RAISE_REVISE_ACU ?? 150);

type Ctx = { params: Promise<{ slug: string }> };

/**
 * Fix it with AI: the founder's raise came back with changes requested. The AI revises it to answer the reviewer's
 * note, the AI listing review and the risk assessment, and saves it as the founder's draft. Nothing is submitted:
 * the founder checks the changes, fills in what only they know, previews, and decides to resubmit.
 * Credits are charged only when the revision is saved.
 */
export const POST = route<Ctx>(async (_req, { params }) => {
  const user = await requireUser();
  await rateLimit(`raise-revise:${user.id}`, 6, 60 * 60_000);
  const { slug: id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw new ApiError(404, 'Raise not found.', 'NOT_FOUND');
  const db = getDb();
  const [p] = await db.select().from(schema.projects).where(and(eq(schema.projects.id, id), eq(schema.projects.ownerId, user.id)));
  if (!p) throw new ApiError(404, 'Raise not found.', 'NOT_FOUND');
  if (p.status !== 'REVISION_REQUESTED') throw new ApiError(409, 'Only a raise sent back for changes can be revised this way.', 'NOT_REVISABLE');

  const charge = isStaff(user) ? 0 : REVISE_ACU;
  if (charge > user.acuPaidBalance + user.acuPromoBalance) {
    throw new ApiError(402, `This needs ${charge} AI credits; you have ${user.acuPaidBalance + user.acuPromoBalance}. Please top up your wallet.`, 'INSUFFICIENT_CREDITS');
  }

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
    });
  } catch (e) {
    if (e instanceof AiNotConfiguredError) throw new ApiError(503, 'AI features are not configured yet.', 'AI_NOT_CONFIGURED');
    console.error('[revise]', e instanceof Error ? e.message : e);
    throw new ApiError(502, 'The AI could not revise your raise. You have not been charged; please try again.', 'AI_FAILED');
  }

  const { changes, founderToDo, successThresholdPct: _pct, fundingType, minimumFundingThreshold, ...fields } = revised;
  const target = publicTargetFor(revised.fundingRequestAmount);
  await updateDraft(user.id, p.id, {
    ...fields,
    fundingType,
    type: fundingType,
    // The AI gives the success threshold as a % of the target; the raise stores the amount.
    minimumFundingThreshold: Math.ceil((target * minimumFundingThreshold) / 100),
  } as never);
  if (charge > 0) await adjustAcu({ userId: user.id, amount: -charge, type: 'AI_DEBIT', note: 'RAISE_REVISE' });
  await audit({ actorId: user.id, action: 'raise.revised_with_ai', entityType: 'project', entityId: p.id, details: { changes: changes.length, toDo: founderToDo.length, credits: charge } });
  return json({ changes, founderToDo, creditsCharged: charge });
});
