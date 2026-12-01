import 'server-only';
import { eq } from 'drizzle-orm';
import { z, type ZodTypeAny } from 'zod';
import { zodToJsonSchema } from 'zod-to-json-schema';
import { getDb, schema } from '../db';
import { anthropicAdapter } from './providers/anthropic';
import { openaiAdapter } from './providers/openai';
import { geminiAdapter } from './providers/gemini';
import { fakeAdapterFromEnv } from './providers/fake';
import {
  ProviderRefusalError,
  ProviderUnavailableError,
  type ConversationRequest,
  type Effort,
  type ProviderAdapter,
  type ProviderId,
  type ToolCall,
  type ToolDef,
  type ToolResult,
  type UserPart,
} from './types';

export * from './types';

/* -------------------------------------------------------------------------- */
/* Providers and settings                                                      */
/* -------------------------------------------------------------------------- */

const fake = fakeAdapterFromEnv();
const ADAPTERS: Record<ProviderId, ProviderAdapter> = {
  anthropic: fake ?? anthropicAdapter,
  openai: openaiAdapter,
  gemini: geminiAdapter,
};

/** Test hook: replace providers with fakes. */
export function __setAdaptersForTests(overrides: Partial<Record<ProviderId, ProviderAdapter>>) {
  Object.assign(ADAPTERS, overrides);
}

export type AiSettings = {
  /** Provider order tried for every task unless a task overrides it. */
  defaultOrder: ProviderId[];
  /** Per-provider overrides; API keys are never stored here (environment only). */
  providers: Partial<Record<ProviderId, { enabled?: boolean; model?: string }>>;
  /** Per-task provider order, e.g. { "agent:kyc-compliance": ["anthropic", "gemini"] }. */
  routes: Record<string, ProviderId[]>;
  /** USD per 1M tokens, per model, used for cost reporting. */
  pricing: Record<string, { input: number; output: number }>;
};

export const DEFAULT_AI_SETTINGS: AiSettings = {
  defaultOrder: ['anthropic', 'openai', 'gemini'],
  providers: {},
  routes: {},
  // Claude list prices; add your contracted OpenAI and Gemini prices in AI settings.
  pricing: {
    'claude-opus-5-5': { input: 4, output: 20 },
  },
};

let cache: { at: number; value: AiSettings } | null = null;

export async function getAiSettings(): Promise<AiSettings> {
  if (cache && Date.now() - cache.at < 30_000) return cache.value;
  let value = DEFAULT_AI_SETTINGS;
  try {
    const [row] = await getDb().select().from(schema.settings).where(eq(schema.settings.key, 'ai'));
    if (row) value = { ...DEFAULT_AI_SETTINGS, ...(row.value as Partial<AiSettings>) };
  } catch {
    // Fall back to defaults if the database is unavailable.
  }
  cache = { at: Date.now(), value };
  return value;
}

export function invalidateAiSettings() {
  cache = null;
}

export async function providerStatus() {
  const s = await getAiSettings();
  return (Object.keys(ADAPTERS) as ProviderId[]).map((id) => ({
    id,
    configured: ADAPTERS[id].isConfigured(),
    enabled: s.providers[id]?.enabled !== false,
    model: s.providers[id]?.model || ADAPTERS[id].defaultModel(),
  }));
}

async function providerOrder(task: string, preferred?: ProviderId[]) {
  const s = await getAiSettings();
  const order = preferred ?? s.routes[task] ?? s.defaultOrder;
  const all = [...order, ...(['anthropic', 'openai', 'gemini'] as ProviderId[]).filter((p) => !order.includes(p))];
  return all
    .filter((id) => s.providers[id]?.enabled !== false && ADAPTERS[id].isConfigured())
    .map((id) => ({ adapter: ADAPTERS[id], model: s.providers[id]?.model || ADAPTERS[id].defaultModel() }));
}

export async function anyProviderConfigured() {
  return (await providerOrder('any')).length > 0;
}

export async function costFor(model: string, inputTokens: number, outputTokens: number) {
  const { pricing } = await getAiSettings();
  const key = Object.keys(pricing).find((k) => model === k || model.startsWith(k));
  if (!key) return 0;
  return (inputTokens * pricing[key].input + outputTokens * pricing[key].output) / 1_000_000;
}

/* -------------------------------------------------------------------------- */
/* JSON schemas                                                                */
/* -------------------------------------------------------------------------- */

const STRIP = new Set(['minimum', 'maximum', 'exclusiveMinimum', 'exclusiveMaximum', 'minLength', 'maxLength', 'minItems', 'maxItems', 'pattern', 'format', 'default', '$schema']);

/**
 * Converts a Zod schema to a portable JSON Schema that all three providers
 * accept: inline (no $ref), closed objects, and no numeric/length constraints
 * (those are enforced afterwards by validating with Zod).
 */
export function toPortableSchema(zodSchema: ZodTypeAny): Record<string, unknown> {
  const raw = zodToJsonSchema(zodSchema, { $refStrategy: 'none', target: 'jsonSchema7' }) as Record<string, unknown>;
  const clean = (node: unknown): unknown => {
    if (Array.isArray(node)) return node.map(clean);
    if (!node || typeof node !== 'object') return node;
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(node)) {
      if (STRIP.has(k)) continue;
      out[k] = clean(v);
    }
    if (out.type === 'object') {
      out.additionalProperties = false;
      out.properties ??= {};
    }
    return out;
  };
  return clean(raw) as Record<string, unknown>;
}

/* -------------------------------------------------------------------------- */
/* Running a task                                                              */
/* -------------------------------------------------------------------------- */

export class AiNotConfiguredError extends Error {
  constructor() {
    super('No AI provider is configured. Add ANTHROPIC_API_KEY, OPENAI_API_KEY or GEMINI_API_KEY.');
  }
}

export interface Tool<I = Record<string, unknown>> extends ToolDef {
  run: (input: I) => Promise<unknown>;
}

export interface RunOptions<T extends ZodTypeAny | undefined> {
  /** Routing key and log label, e.g. "feature:NICHE_FINDER" or "agent:kyc-compliance". */
  task: string;
  system: string;
  user: string | UserPart[];
  tools?: Tool[];
  output?: T;
  effort?: Effort;
  maxTokens?: number;
  /** At most this many model turns (tool round-trips) before giving up. */
  maxTurns?: number;
  preferred?: ProviderId[];
  userId?: string | null;
  projectId?: string | null;
  agentRunId?: string | null;
}

export interface RunResult<O> {
  output: O;
  text: string;
  provider: ProviderId;
  model: string;
  usage: { inputTokens: number; outputTokens: number };
  costUsd: number;
  steps: { tool: string; input: unknown; ok: boolean; ms: number }[];
  latencyMs: number;
}

function parseJson(text: string): unknown {
  const trimmed = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '');
  return JSON.parse(trimmed);
}

async function runOnProvider<T extends ZodTypeAny | undefined>(
  adapter: ProviderAdapter,
  model: string,
  opts: RunOptions<T>
): Promise<Omit<RunResult<T extends ZodTypeAny ? z.output<T> : string>, 'latencyMs' | 'costUsd'>> {
  const jsonSchema = opts.output ? { name: opts.task.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 60), schema: toPortableSchema(opts.output) } : undefined;
  const req: ConversationRequest = {
    system: opts.system,
    user: typeof opts.user === 'string' ? [{ type: 'text', text: opts.user }] : opts.user,
    tools: opts.tools?.map(({ name, description, parameters }) => ({ name, description, parameters })),
    jsonSchema,
    effort: opts.effort,
    maxTokens: opts.maxTokens,
  };
  const conv = adapter.start(model, req);
  const usage = { inputTokens: 0, outputTokens: 0 };
  const steps: RunResult<unknown>['steps'] = [];
  const maxTurns = opts.maxTurns ?? 8;
  let servedModel = model;
  let pending: ToolResult[] | undefined;
  let repaired = false;

  for (let turn = 0; turn < maxTurns + 1; turn++) {
    const res = await conv.next(pending);
    usage.inputTokens += res.usage.inputTokens;
    usage.outputTokens += res.usage.outputTokens;
    servedModel = res.model;

    if (res.stop === 'tool_use' && res.toolCalls.length) {
      if (turn >= maxTurns) throw new ProviderUnavailableError(adapter.id, 'The agent used too many steps.', false);
      pending = await Promise.all(res.toolCalls.map((c) => executeTool(opts.tools ?? [], c, steps)));
      continue;
    }

    if (!opts.output) return { output: res.text as never, text: res.text, provider: adapter.id, model: servedModel, usage, steps };

    try {
      const value = (opts.output as ZodTypeAny).parse(parseJson(res.text));
      return { output: value, text: res.text, provider: adapter.id, model: servedModel, usage, steps };
    } catch (e) {
      if (repaired) throw new ProviderUnavailableError(adapter.id, 'The model did not return valid structured output.', false);
      repaired = true;
      // One repair attempt: tell the model what was wrong. Sent as a plain follow-up turn.
      const problem = e instanceof z.ZodError ? e.errors.slice(0, 5).map((x) => `${x.path.join('.')}: ${x.message}`).join('; ') : 'Response was not valid JSON.';
      pending = [];
      const fix = await adapter
        .start(model, { ...req, tools: undefined, user: [...req.user, { type: 'text', text: `Your previous answer was invalid (${problem}). Previous answer:\n${res.text}\n\nReturn only corrected JSON matching the schema.` }] })
        .next();
      usage.inputTokens += fix.usage.inputTokens;
      usage.outputTokens += fix.usage.outputTokens;
      const value = (opts.output as ZodTypeAny).parse(parseJson(fix.text));
      return { output: value, text: fix.text, provider: adapter.id, model: fix.model, usage, steps };
    }
  }
  throw new ProviderUnavailableError(adapter.id, 'The agent did not finish.', false);
}

async function executeTool(tools: Tool[], call: ToolCall, steps: RunResult<unknown>['steps']): Promise<ToolResult> {
  const t0 = Date.now();
  const tool = tools.find((t) => t.name === call.name);
  if (!tool) {
    steps.push({ tool: call.name, input: call.input, ok: false, ms: 0 });
    return { id: call.id, name: call.name, output: `Unknown tool "${call.name}".`, isError: true };
  }
  if ('__invalid_json' in call.input) {
    steps.push({ tool: call.name, input: call.input, ok: false, ms: 0 });
    return { id: call.id, name: call.name, output: 'Tool arguments were not valid JSON. Please retry.', isError: true };
  }
  try {
    const result = await tool.run(call.input);
    steps.push({ tool: call.name, input: call.input, ok: true, ms: Date.now() - t0 });
    const text = typeof result === 'string' ? result : JSON.stringify(result);
    return { id: call.id, name: call.name, output: text.length > 60_000 ? `${text.slice(0, 60_000)}…(truncated)` : text };
  } catch (e) {
    steps.push({ tool: call.name, input: call.input, ok: false, ms: Date.now() - t0 });
    return { id: call.id, name: call.name, output: e instanceof Error ? e.message : 'Tool failed.', isError: true };
  }
}

/**
 * Runs a task on the first available provider, failing over to the next on
 * outages, rate limits or missing keys. Every attempt is logged in ai_requests.
 */
export async function runAi<T extends ZodTypeAny | undefined = undefined>(
  opts: RunOptions<T>
): Promise<RunResult<T extends ZodTypeAny ? z.output<T> : string>> {
  const candidates = await providerOrder(opts.task, opts.preferred);
  if (!candidates.length) throw new AiNotConfiguredError();

  const errors: string[] = [];
  for (const { adapter, model } of candidates) {
    const t0 = Date.now();
    try {
      const r = await runOnProvider(adapter, model, opts);
      const latencyMs = Date.now() - t0;
      const costUsd = await costFor(r.model, r.usage.inputTokens, r.usage.outputTokens);
      await logRequest({ ...opts, provider: adapter.id, model: r.model, status: 'SUCCESS', usage: r.usage, costUsd, latencyMs, output: r.output });
      return { ...r, costUsd, latencyMs };
    } catch (e) {
      const latencyMs = Date.now() - t0;
      const message = e instanceof Error ? e.message : String(e);
      await logRequest({ ...opts, provider: adapter.id, model, status: e instanceof ProviderRefusalError ? 'REFUSED' : 'FAILED', usage: { inputTokens: 0, outputTokens: 0 }, costUsd: 0, latencyMs, error: message });
      // A safety refusal is respected, not routed to another provider.
      if (e instanceof ProviderRefusalError) throw e;
      errors.push(`${adapter.id}: ${message}`);
      if (e instanceof ProviderUnavailableError || !(e instanceof Error)) continue;
      continue;
    }
  }
  throw new ProviderUnavailableError(candidates[0].adapter.id, `All AI providers failed (${errors.join(' | ')})`, false);
}

async function logRequest(r: {
  task: string;
  provider: ProviderId;
  model: string;
  status: string;
  usage: { inputTokens: number; outputTokens: number };
  costUsd: number;
  latencyMs: number;
  output?: unknown;
  error?: string;
  userId?: string | null;
  projectId?: string | null;
  agentRunId?: string | null;
}) {
  try {
    await getDb().insert(schema.aiRequests).values({
      userId: r.userId ?? null,
      projectId: r.projectId ?? null,
      feature: r.task.slice(0, 60),
      status: r.status,
      provider: r.provider,
      model: r.model.slice(0, 80),
      inputTokens: r.usage.inputTokens,
      outputTokens: r.usage.outputTokens,
      providerCost: r.costUsd,
      latencyMs: r.latencyMs,
      agentRunId: r.agentRunId ?? null,
      output: r.status === 'SUCCESS' && !r.agentRunId ? (r.output as object) : null,
      error: r.error?.slice(0, 1000) ?? null,
    });
  } catch (e) {
    console.error('[ai] failed to log request', e);
  }
}
