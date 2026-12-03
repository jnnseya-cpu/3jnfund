import { z } from 'zod';
import { and, eq, gte, sql } from 'drizzle-orm';
import { getDb, schema } from '@3jn/backend/db';
import { route, json, readJson } from '@3jn/backend/http';
import { requireRole } from '@3jn/backend/auth';
import { audit } from '@3jn/backend/audit';
import { getAiSettings, invalidateAiSettings, providerStatus, DEFAULT_AI_SETTINGS, PROVIDER_LABELS } from '@3jn/backend/ai/gateway';
import { AGENTS } from '@3jn/backend/agents/defs';
import { getAgentSettings } from '@3jn/backend/agents/core';

export const dynamic = 'force-dynamic';

/** Everything the AI control centre shows: providers, routing, agents and 7-day usage. */
export const GET = route(async () => {
  await requireRole('ADMIN', 'COMPLIANCE_OFFICER', 'ACCOUNTING_OPERATOR');
  const db = getDb();
  const since = new Date(Date.now() - 7 * 86400_000);
  const [settings, providers, agentSettings, usage, runs, daily] = await Promise.all([
    getAiSettings(),
    providerStatus(),
    getAgentSettings(),
    db
      .select({
        provider: schema.aiRequests.provider,
        requests: sql<number>`count(*)::int`,
        failures: sql<number>`count(*) filter (where ${schema.aiRequests.status} <> 'SUCCESS')::int`,
        inputTokens: sql<number>`coalesce(sum(${schema.aiRequests.inputTokens}),0)::int`,
        outputTokens: sql<number>`coalesce(sum(${schema.aiRequests.outputTokens}),0)::int`,
        costUsd: sql<number>`coalesce(sum(${schema.aiRequests.providerCost}),0)::float`,
        avgLatencyMs: sql<number>`coalesce(avg(${schema.aiRequests.latencyMs}) filter (where ${schema.aiRequests.status} = 'SUCCESS'),0)::int`,
      })
      .from(schema.aiRequests)
      .where(gte(schema.aiRequests.createdAt, since))
      .groupBy(schema.aiRequests.provider),
    db
      .select({ agent: schema.agentRuns.agent, status: schema.agentRuns.status, n: sql<number>`count(*)::int` })
      .from(schema.agentRuns)
      .where(gte(schema.agentRuns.createdAt, since))
      .groupBy(schema.agentRuns.agent, schema.agentRuns.status),
    db
      .select({ day: sql<string>`to_char(date_trunc('day', ${schema.aiRequests.createdAt}), 'YYYY-MM-DD')`, provider: schema.aiRequests.provider, n: sql<number>`count(*)::int` })
      .from(schema.aiRequests)
      .where(and(gte(schema.aiRequests.createdAt, since), eq(schema.aiRequests.status, 'SUCCESS')))
      .groupBy(sql`1`, schema.aiRequests.provider),
  ]);

  return json({
    providers: providers.map((p) => ({ ...p, label: PROVIDER_LABELS[p.id] })),
    settings: { defaultOrder: settings.defaultOrder, routes: settings.routes, pricing: settings.pricing },
    agents: AGENTS.map((a) => {
      const mine = runs.filter((r) => r.agent === a.key);
      const count = (s: string) => mine.find((r) => r.status === s)?.n ?? 0;
      return {
        key: a.key,
        name: a.name,
        job: a.job,
        triggers: a.triggers,
        autoPolicy: a.autoPolicy,
        autonomy: agentSettings[a.key]?.autonomy ?? a.defaultAutonomy,
        runs7d: mine.reduce((s, r) => s + r.n, 0),
        applied7d: count('APPLIED'),
        awaiting: count('AWAITING_APPROVAL'),
        failed7d: count('FAILED'),
      };
    }),
    usage,
    daily,
  });
});

const providerId = z.enum(['anthropic', 'openai', 'gemini']);
const body = z.object({
  defaultOrder: z.array(providerId).min(1).max(3).optional(),
  providers: z.partialRecord(providerId, z.object({ enabled: z.boolean().optional(), model: z.string().trim().max(80).optional() })).optional(),
  routes: z.record(z.string().max(80), z.array(providerId).max(3)).optional(),
  pricing: z.record(z.string().max(80), z.object({ input: z.number().min(0).max(1000), output: z.number().min(0).max(1000) })).optional(),
  agents: z.record(z.string().max(60), z.object({ autonomy: z.enum(['off', 'recommend', 'auto']) })).optional(),
});

/** Only admins change AI behaviour; every change is audited. */
export const PUT = route(async (req) => {
  const admin = await requireRole('ADMIN');
  const input = await readJson(req, body);
  const db = getDb();
  const current = await getAiSettings();
  const next = {
    defaultOrder: input.defaultOrder ?? current.defaultOrder,
    providers: { ...current.providers, ...(input.providers ?? {}) },
    routes: input.routes ?? current.routes,
    pricing: { ...DEFAULT_AI_SETTINGS.pricing, ...current.pricing, ...(input.pricing ?? {}) },
  };
  await db.insert(schema.settings).values({ key: 'ai', value: next, updatedBy: admin.id }).onConflictDoUpdate({ target: schema.settings.key, set: { value: next, updatedBy: admin.id, updatedAt: new Date() } });
  if (input.agents) {
    const known = new Set(AGENTS.map((a) => a.key));
    const agents = { ...(await getAgentSettings()) };
    for (const [k, v] of Object.entries(input.agents)) if (known.has(k)) agents[k] = v;
    await db.insert(schema.settings).values({ key: 'agents', value: agents, updatedBy: admin.id }).onConflictDoUpdate({ target: schema.settings.key, set: { value: agents, updatedBy: admin.id, updatedAt: new Date() } });
  }
  invalidateAiSettings();
  await audit({ actorId: admin.id, action: 'ai.settings_updated', entityType: 'settings', entityId: 'ai', details: input });
  return json({ ok: true });
});
