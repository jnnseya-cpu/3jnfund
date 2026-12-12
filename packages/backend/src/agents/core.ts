import 'server-only';
import { eq } from 'drizzle-orm';
import { getDb, schema } from '../db';
import type { RunResult, Tool, UserPart } from '../ai/gateway';
import { runAi, AiNotConfiguredError } from '../ai/gateway';
import { reviewKyc, decideProject } from '../decisions';
import { audit } from '../audit';
import { emit } from '../comms';
import type { ZodTypeAny } from 'zod';

/* -------------------------------------------------------------------------- */
/* Types                                                                       */
/* -------------------------------------------------------------------------- */

export type Autonomy = 'off' | 'recommend' | 'auto';

/** Changes an agent can propose. Applied automatically or after a person approves. */
export type AgentAction =
  | { type: 'kyc.review'; applicationId: string; status: 'APPROVED' | 'REJECTED'; notes: string }
  | { type: 'project.decision'; projectId: string; decision: 'LIVE' | 'REJECTED' | 'REVISION_REQUESTED'; notes: string }
  | { type: 'notify.users'; userIds: string[]; title: string; description: string; link: string }
  | { type: 'notify.staff'; title: string; description: string; link: string }
  | { type: 'risk.publish'; projectId: string; assessment: RiskPublish }
  | { type: 'royalty.approve'; periodId: string; notes: string; submittedAt?: string | null };

export type RiskPublish = {
  level: string;
  score: number;
  dimensions: { key: string; label: string; score: number; note: string }[];
  keyRisks: { title: string; severity: string; detail: string; mitigation: string }[];
  strengths: string[];
  questionsForFounder: string[];
  sources?: { title: string; url: string }[];
  fundingCheck?: { neededUsd: number; raisingUsd: number; coveragePct: number; needs: { item: string; costUsd: number; basis: string }[]; verdict: string };
  summary: string;
  provider: string | null;
  model: string | null;
};

export interface AgentOutcome {
  output: unknown;
  ai: RunResult<unknown> | null;
  /** What the agent proposes to do, if anything. */
  action?: AgentAction | null;
  /** The agent's own safety rules allow this action without a person (only used in "auto"). */
  safeToAutoApply?: boolean;
}

export interface AgentContext {
  runId: string;
  subjectId?: string | null;
  requestedBy?: string | null;
  input?: Record<string, unknown>;
}

export interface AgentDef {
  key: string;
  name: string;
  /** One-line job description shown in the control centre. */
  job: string;
  triggers: string;
  defaultAutonomy: Autonomy;
  /** What "auto" allows this agent to do on its own. */
  autoPolicy: string;
  subjectType?: string;
  run(ctx: AgentContext): Promise<AgentOutcome>;
}

/* -------------------------------------------------------------------------- */
/* Settings                                                                    */
/* -------------------------------------------------------------------------- */

export type AgentSettings = Record<string, { autonomy?: Autonomy }>;

export async function getAgentSettings(): Promise<AgentSettings> {
  try {
    const [row] = await getDb().select().from(schema.settings).where(eq(schema.settings.key, 'agents'));
    return (row?.value as AgentSettings) ?? {};
  } catch {
    return {};
  }
}

/**
 * Decisions that grant trust are always confirmed by a person, whatever the agent's autonomy: approving someone's
 * identity, and putting a raise in front of investors. The AI reads files and texts written by the applicant or the
 * founder, so a forged document or an instruction hidden in a description must never be enough on its own.
 * Rejections and requests for changes still apply automatically.
 */
export function grantsTrust(action: AgentAction): boolean {
  return (action.type === 'kyc.review' && action.status === 'APPROVED') || (action.type === 'project.decision' && action.decision === 'LIVE');
}

export async function autonomyFor(def: AgentDef): Promise<Autonomy> {
  return (await getAgentSettings())[def.key]?.autonomy ?? def.defaultAutonomy;
}

/** Runs one AI task on behalf of an agent, tagging logs with the run id. */
export function agentAi<T extends ZodTypeAny>(ctx: AgentContext, def: AgentDef, opts: { system: string; user: string | UserPart[]; tools?: Tool[]; output: T; effort?: 'low' | 'medium' | 'high'; research?: { maxSearches?: number; focus?: string }; maxTurns?: number }) {
  return runAi({ task: `agent:${def.key}`, agentRunId: ctx.runId, maxTurns: 10, ...opts });
}

/* -------------------------------------------------------------------------- */
/* Applying actions                                                            */
/* -------------------------------------------------------------------------- */

export async function applyAction(action: AgentAction, deciderId: string | null, runId: string) {
  switch (action.type) {
    case 'kyc.review':
      return reviewKyc({ applicationId: action.applicationId, status: action.status, notes: action.notes, reviewerId: deciderId, agentRunId: runId });
    case 'project.decision': {
      const p = await decideProject({ projectId: action.projectId, decision: action.decision, notes: action.notes, reviewerId: deciderId, agentRunId: runId });
      if (action.decision === 'LIVE') {
        const { onProjectLive } = await import('./triggers');
        onProjectLive(p.id);
      }
      return p;
    }
    case 'risk.publish': {
      const [row] = await getDb()
        .insert(schema.riskAssessments)
        .values({ projectId: action.projectId, ...action.assessment, agentRunId: runId })
        .returning();
      return row;
    }
    case 'royalty.approve': {
      const { approvePeriod } = await import('../royalty');
      // Auto-applied: the agent run is the approver. Approved by staff from the control centre: that person is.
      return approvePeriod({ periodId: action.periodId, approverId: deciderId, agentRunId: deciderId ? null : runId, submittedAt: action.submittedAt });
    }
    case 'notify.users':
      for (const id of action.userIds) await emit('agent.user_notice', id, action.title, action.description, action.link);
      return { notified: action.userIds.length };
    case 'notify.staff': {
      const { inArray } = await import('drizzle-orm');
      const staff = await getDb()
        .select({ id: schema.users.id })
        .from(schema.users)
        .where(inArray(schema.users.role, ['ADMIN', 'SUPER_ADMIN', 'COMPLIANCE_OFFICER']));
      for (const s of staff) await emit('agent.staff_alert', s.id, action.title, action.description, action.link);
      return { notified: staff.length };
    }
  }
}

/* -------------------------------------------------------------------------- */
/* Running an agent                                                            */
/* -------------------------------------------------------------------------- */

export async function runAgent(def: AgentDef, opts: { trigger: 'event' | 'schedule' | 'manual'; subjectId?: string | null; requestedBy?: string | null; input?: Record<string, unknown> }) {
  const autonomy = await autonomyFor(def);
  if (autonomy === 'off' && opts.trigger !== 'manual') return null;

  const db = getDb();
  const [run] = await db
    .insert(schema.agentRuns)
    .values({ agent: def.key, trigger: opts.trigger, subjectType: def.subjectType ?? null, subjectId: opts.subjectId ?? null, requestedBy: opts.requestedBy ?? null })
    .returning();

  try {
    const outcome = await def.run({ runId: run.id, subjectId: opts.subjectId, requestedBy: opts.requestedBy, input: opts.input });
    const base = {
      output: outcome.output as object,
      provider: outcome.ai?.provider ?? null,
      model: outcome.ai?.model ?? null,
      steps: outcome.ai?.steps ?? [],
      inputTokens: outcome.ai?.usage.inputTokens ?? 0,
      outputTokens: outcome.ai?.usage.outputTokens ?? 0,
      costUsd: outcome.ai?.costUsd ?? 0,
      proposedAction: outcome.action ?? null,
      finishedAt: new Date(),
    };

    if (!outcome.action) {
      await db.update(schema.agentRuns).set({ ...base, status: 'COMPLETED' }).where(eq(schema.agentRuns.id, run.id));
    } else if (autonomy === 'auto' && outcome.safeToAutoApply && !grantsTrust(outcome.action)) {
      await applyAction(outcome.action, null, run.id);
      await db.update(schema.agentRuns).set({ ...base, status: 'APPLIED', decidedAt: new Date() }).where(eq(schema.agentRuns.id, run.id));
    } else {
      await db.update(schema.agentRuns).set({ ...base, status: 'AWAITING_APPROVAL' }).where(eq(schema.agentRuns.id, run.id));
    }
    await audit({ actorId: null, action: `agent.${def.key}.run`, entityType: def.subjectType ?? 'system', entityId: opts.subjectId ?? null, details: { runId: run.id, provider: base.provider, action: outcome.action?.type ?? null, autonomy } });
  } catch (e) {
    const notConfigured = e instanceof AiNotConfiguredError;
    await db
      .update(schema.agentRuns)
      // Always a reason people can read, never an empty error.
      .set({ status: notConfigured ? 'SKIPPED' : 'FAILED', error: (e instanceof Error ? e.message || e.name : String(e) || 'Unknown error').slice(0, 2000), finishedAt: new Date() })
      .where(eq(schema.agentRuns.id, run.id));
    if (!notConfigured) console.error(`[agent:${def.key}] run ${run.id} failed`, e);
  }
  const [final] = await db.select().from(schema.agentRuns).where(eq(schema.agentRuns.id, run.id));
  return final;
}

/** A staff member approves or dismisses an agent's proposal. */
export async function decideRun(runId: string, approve: boolean, staffId: string) {
  const db = getDb();
  const [run] = await db.select().from(schema.agentRuns).where(eq(schema.agentRuns.id, runId));
  if (!run) throw new Error('Run not found');
  if (run.status !== 'AWAITING_APPROVAL') throw new Error('This run is not waiting for approval.');
  if (approve && run.proposedAction) await applyAction(run.proposedAction as AgentAction, staffId, run.id);
  const [updated] = await db
    .update(schema.agentRuns)
    .set({ status: approve ? 'APPLIED' : 'DISMISSED', decidedBy: staffId, decidedAt: new Date() })
    .where(eq(schema.agentRuns.id, runId))
    .returning();
  await audit({ actorId: staffId, action: approve ? 'agent.proposal_approved' : 'agent.proposal_dismissed', entityType: 'agent_run', entityId: runId, details: { agent: run.agent } });
  return updated;
}
