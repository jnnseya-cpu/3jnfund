import 'server-only';
import { createHash } from 'node:crypto';
import { and, eq, gt } from 'drizzle-orm';
import { z, type ZodTypeAny } from 'zod';
import { getDb, schema } from '../db';
import { anthropicAdapter } from './providers/anthropic';
import { openaiAdapter } from './providers/openai';
import { geminiAdapter } from './providers/gemini';
import { fakeAdapterFromEnv } from './providers/fake';
import type { WebSource } from './types';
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
  /**
   * Model per task for a provider, overriding its default model. Keys are task names ("agent:support-concierge"),
   * prefixes ending in "*" ("seo:*"), or "research:*" for the live-research step of any task.
   */
  taskModels: Record<string, Partial<Record<ProviderId, string>>>;
};

export const DEFAULT_AI_SETTINGS: AiSettings = {
  defaultOrder: ['anthropic', 'openai', 'gemini'],
  providers: {},
  routes: {},
  // Claude list prices (USD per 1M tokens); add your contracted OpenAI and Gemini prices in AI settings.
  pricing: {
    'claude-opus-5-5': { input: 4, output: 20 },
    'claude-sonnet-5-5': { input: 2, output: 10 },
    'claude-haiku-5-5': { input: 0.1, output: 0.5 },
  },
  // Cost control: the strongest model where judgement matters (risk, listing review, identity, founder tools);
  // Sonnet to gather web research (mostly reading and summarising); Haiku for chat and short texts.
  taskModels: {
    'research:*': { anthropic: 'claude-sonnet-5-5' },
    'agent:support-concierge': { anthropic: 'claude-haiku-5-5' },
    'agent:launch-announcer': { anthropic: 'claude-haiku-5-5' },
    'seo:*': { anthropic: 'claude-haiku-5-5' },
    'agent:ops-monitor': { anthropic: 'claude-sonnet-5-5' },
    'prompt:generateBlogPostPrompt': { anthropic: 'claude-sonnet-5-5' },
    'prompt:generateSeoMetadataPrompt': { anthropic: 'claude-haiku-5-5' },
    'raise:sync-offer': { anthropic: 'claude-sonnet-5-5' },
  },
};

/** The model a provider uses for a task (or for the task's research step), from the per-task settings. */
export function modelForTask(s: AiSettings, provider: ProviderId, task: string, phase?: 'research') {
  const keys = phase === 'research' ? [`research:${task}`, 'research:*'] : [task];
  for (const k of keys) {
    const exact = s.taskModels?.[k]?.[provider];
    if (exact) return exact;
  }
  if (phase !== 'research') {
    const prefix = Object.keys(s.taskModels ?? {})
      .filter((k) => k.endsWith('*') && !k.startsWith('research:') && task.startsWith(k.slice(0, -1)))
      .sort((a, b) => b.length - a.length)[0];
    const m = prefix ? s.taskModels[prefix]?.[provider] : undefined;
    if (m) return m;
  }
  return null;
}

let cache: { at: number; value: AiSettings } | null = null;

export async function getAiSettings(): Promise<AiSettings> {
  if (cache && Date.now() - cache.at < 30_000) return cache.value;
  let value = DEFAULT_AI_SETTINGS;
  try {
    const [row] = await getDb().select().from(schema.settings).where(eq(schema.settings.key, 'ai'));
    if (row) {
      const saved = row.value as Partial<AiSettings>;
      // Saved prices add to (or override) the built-in list prices; they never wipe them out.
      value = {
        ...DEFAULT_AI_SETTINGS,
        ...saved,
        pricing: { ...DEFAULT_AI_SETTINGS.pricing, ...(saved.pricing ?? {}) },
        taskModels: { ...DEFAULT_AI_SETTINGS.taskModels, ...(saved.taskModels ?? {}) },
      };
    }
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
    .map((id) => {
      const fallback = s.providers[id]?.model || ADAPTERS[id].defaultModel();
      return { adapter: ADAPTERS[id], model: modelForTask(s, id, task) || fallback, researchModel: modelForTask(s, id, task, 'research') || fallback };
    });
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

const STRIP = new Set(['propertyNames', 'minimum', 'maximum', 'exclusiveMinimum', 'exclusiveMaximum', 'minLength', 'maxLength', 'minItems', 'maxItems', 'pattern', 'format', 'default', '$schema']);

/**
 * Converts a Zod schema to a portable JSON Schema that all three providers
 * accept: inline (no $ref), closed objects, and no numeric/length constraints
 * (those are enforced afterwards by validating with Zod).
 */
export function toPortableSchema(zodSchema: ZodTypeAny): Record<string, unknown> {
  const raw = z.toJSONSchema(zodSchema, { target: 'draft-7', io: 'input', unrepresentable: 'any' }) as Record<string, unknown>;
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
  /**
   * Deep research before answering: a high-effort pass with live web search and
   * page reading writes a sourced research brief; the answer is then built from
   * that brief only. Sources the answer cites are kept only if the search
   * actually retrieved them.
   */
  research?: {
    maxSearches?: number;
    focus?: string;
    /**
     * What to research, when it is not the whole request: the brief is then kept under this subject alone, so several
     * calls (and a research started early with prepareResearch) share one brief.
     */
    subject?: string;
  };
  /** Name of the structured output (defaults to the task); lets one task ask for several shapes. */
  schemaName?: string;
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
  /** Pages retrieved by live research (empty when research was not used). */
  sources: WebSource[];
}

const RESEARCH_SYSTEM = `You are a meticulous research analyst preparing evidence for an investment platform.
Research the question below exhaustively before writing anything. Use your whole search budget: run many narrow, targeted
searches (not one broad one), open and read the most relevant pages in full rather than relying on search snippets, and follow
leads from one source to the next.
- Search in the country's own languages as well as English (for example French, Portuguese, Arabic, Swahili, Spanish), because
  local prices, regulators, trade bodies and news are often published only in them.
- Look at this exact city or region first, then the country, then neighbouring markets as a comparison, and say which level
  each figure comes from.
- Prefer primary and local sources: national statistics offices, central banks, regulators and licensing bodies, industry associations, local news, company websites, published price lists, credible reports. Note each source's publication date and prefer the last two years.
- Find concrete, location-specific facts: prices and costs in local currency (with a USD conversion and the rate used), wages, rents, demand indicators, named competitors, required licences and permits, taxes, import duties, seasonality, infrastructure constraints.
- Cross-check important figures across at least two sources; say when sources disagree.
- Do not search for private individuals or personal data.
Write a structured research brief with headings: Key findings (each with its figure and source URL), Competitors, Regulation and licences, Costs and prices, Demand signals, Risks, and Gaps (what you could not verify).
Never fill a gap with generic statements that would apply to any business anywhere; say plainly that the evidence was not found.
The brief is only useful if it is specific: figures with units, dates and sources; named companies, regulators, laws and places.`;

/**
 * Added to every AI request on the platform. The user's standard: deep, specific work, never generic filler.
 */
const SPECIFICITY_RULES = `Quality standard (applies to everything you write):
- Think the problem through in depth before answering: work out the numbers, test them against each other and against the evidence, and consider what a sceptical expert in this sector and country would challenge.
- Be specific to this exact case: name the business, its city or country, its sector, its customers, competitors, suppliers, regulators and laws where relevant, and give figures with units, currency and the period they cover.
- Before you answer, delete every sentence that would be equally true for a different business in a different country (for example "competition is a risk", "marketing is important", "the market is growing"). Replace it with the specific fact, or say plainly what is not known.
- Never invent facts, figures, names or sources. Label estimates as estimates and state the assumption behind each.`;

/** Appended to every answer built on research. */
const GROUNDED_RULES = `Use only facts from the research brief above, or clearly labelled assumptions. Be specific to this case: generic advice that would fit any business anywhere is not acceptable. If the brief has no evidence for something, say so. Where the answer has a "sources" field, list the URLs you relied on, copied exactly from the brief.`;

async function researchOnProvider(adapter: ProviderAdapter, model: string, opts: RunOptions<ZodTypeAny | undefined>) {
  const subject = opts.research?.subject;
  const user = subject ? [{ type: 'text' as const, text: subject }] : typeof opts.user === 'string' ? [{ type: 'text' as const, text: opts.user }] : opts.user;
  const conv = adapter.start(model, {
    system: `${RESEARCH_SYSTEM}\n\nContext for this task:\n${opts.system}`,
    user: [...user, { type: 'text', text: `Research this now${opts.research?.focus ? `, focusing on: ${opts.research.focus}` : ''}. Today's date is ${new Date().toISOString().slice(0, 10)}.` }],
    webSearch: { maxUses: opts.research?.maxSearches ?? 6 },
    // Finding and summarising sources needs less deep thinking than the judgement that follows.
    effort: 'medium',
    maxTokens: 12000,
  });
  const res = await conv.next();
  const seen = new Set<string>();
  const sources = (res.sources ?? []).filter((s) => /^https?:\/\//i.test(s.url) && !seen.has(s.url) && seen.add(s.url)).slice(0, 30);
  return { brief: res.text.trim(), sources, usage: res.usage };
}

/** Research briefs are reused for this long for the exact same task and input. */
const BRIEF_TTL_MS = 24 * 3600_000;

/** Identifies one research task: the task, its instructions, its input and its focus. Images are included by content. */
function briefKey(opts: RunOptions<ZodTypeAny | undefined>) {
  const subject = opts.research?.subject;
  if (subject) return createHash('sha256').update(JSON.stringify([opts.task, 'subject', subject, opts.research?.focus ?? '', opts.research?.maxSearches ?? 8])).digest('hex');
  const user = typeof opts.user === 'string' ? opts.user : JSON.stringify(opts.user);
  return createHash('sha256').update(JSON.stringify([opts.task, opts.system, user, opts.research?.focus ?? '', opts.research?.maxSearches ?? 8])).digest('hex');
}

async function cachedBrief(key: string) {
  try {
    const [row] = await getDb()
      .select()
      .from(schema.aiResearchBriefs)
      .where(and(eq(schema.aiResearchBriefs.cacheKey, key), gt(schema.aiResearchBriefs.createdAt, new Date(Date.now() - BRIEF_TTL_MS))));
    return row ?? null;
  } catch {
    return null; // A missing cache never stops the AI.
  }
}

async function saveBrief(key: string, task: string, brief: string, sources: WebSource[], provider: string, model: string) {
  if (!brief) return;
  try {
    const values = { cacheKey: key, task: task.slice(0, 80), brief, sources, provider, model: model.slice(0, 80), createdAt: new Date() };
    await getDb().insert(schema.aiResearchBriefs).values(values).onConflictDoUpdate({ target: schema.aiResearchBriefs.cacheKey, set: values });
  } catch (e) {
    console.error('[ai] could not keep the research brief', e instanceof Error ? e.message : e);
  }
}

/** Keeps only cited sources that the research actually retrieved (no invented links). */
function keepRetrievedSources(output: unknown, retrieved: WebSource[]): unknown {
  // With nothing retrieved, every cited link would be invented: all are dropped. Only web links are ever kept.
  if (!output || typeof output !== 'object') return output;
  const allowed = new Map(retrieved.filter((s) => /^https?:\/\//i.test(s.url)).map((s) => [s.url, s]));
  const clean = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(clean);
    if (!v || typeof v !== 'object') return v;
    const o = { ...(v as Record<string, unknown>) };
    for (const [k, val] of Object.entries(o)) {
      if (k === 'sources' && Array.isArray(val)) {
        o[k] = val.filter((s) => s && typeof s === 'object' && allowed.has((s as WebSource).url)).map((s) => ({ title: (s as WebSource).title || allowed.get((s as WebSource).url)?.title || (s as WebSource).url, url: (s as WebSource).url }));
      } else o[k] = clean(val);
    }
    return o;
  };
  return clean(output);
}

function parseJson(text: string): unknown {
  const trimmed = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '');
  return JSON.parse(trimmed);
}

async function runOnProvider<T extends ZodTypeAny | undefined>(
  adapter: ProviderAdapter,
  model: string,
  opts: RunOptions<T>
): Promise<Omit<RunResult<T extends ZodTypeAny ? z.output<T> : string>, 'latencyMs' | 'costUsd' | 'sources'>> {
  const jsonSchema = opts.output ? { name: (opts.schemaName ?? opts.task).replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 60), schema: toPortableSchema(opts.output) } : undefined;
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
      const value = (opts.output as ZodTypeAny).parse(parseJson(res.text)) as never;
      return { output: value, text: res.text, provider: adapter.id, model: servedModel, usage, steps };
    } catch (e) {
      if (repaired) throw new ProviderUnavailableError(adapter.id, 'The model did not return valid structured output.', false);
      repaired = true;
      // One repair attempt: tell the model what was wrong. Sent as a plain follow-up turn.
      const problem = e instanceof z.ZodError ? e.issues.slice(0, 5).map((x) => `${x.path.join('.')}: ${x.message}`).join('; ') : 'Response was not valid JSON.';
      pending = [];
      const fix = await adapter
        .start(model, { ...req, tools: undefined, user: [...req.user, { type: 'text', text: `Your previous answer was invalid (${problem}). Previous answer:\n${res.text}\n\nReturn only corrected JSON matching the schema.` }] })
        .next();
      usage.inputTokens += fix.usage.inputTokens;
      usage.outputTokens += fix.usage.outputTokens;
      const value = (opts.output as ZodTypeAny).parse(parseJson(fix.text)) as never;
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

/** Research briefs being written right now in this server, so calls that need the same brief wait for one run. */
const briefsInFlight = new Map<string, Promise<{ brief: string; sources: WebSource[] }>>();

/** The research brief for a request: kept from an earlier run (or one still running), or researched now and kept. */
async function briefFor(adapter: ProviderAdapter, researchModel: string, opts: RunOptions<ZodTypeAny | undefined>) {
  const key = briefKey(opts);
  const kept = await cachedBrief(key);
  if (kept) return { brief: kept.brief, sources: kept.sources as WebSource[] };
  const running = briefsInFlight.get(key);
  if (running) return running;
  const work = (async () => {
    const tr = Date.now();
    const fresh = await researchOnProvider(adapter, researchModel, opts);
    await saveBrief(key, opts.task, fresh.brief, fresh.sources, adapter.id, researchModel);
    // Logged as soon as it is done, at its own model's price, so its cost counts even if the answer fails.
    await logRequest({
      ...opts,
      task: `${opts.task}:research`.slice(0, 60),
      provider: adapter.id,
      model: researchModel,
      status: 'SUCCESS',
      usage: fresh.usage,
      costUsd: await costFor(researchModel, fresh.usage.inputTokens, fresh.usage.outputTokens),
      latencyMs: Date.now() - tr,
    });
    return { brief: fresh.brief, sources: fresh.sources };
  })();
  briefsInFlight.set(key, work);
  try {
    return await work;
  } finally {
    briefsInFlight.delete(key);
  }
}

/**
 * Runs only the live-research step of a task and keeps its brief, so a later runAi with the same research subject
 * starts writing straight away (for example, research started while the founder is still filling in a form).
 */
export async function prepareResearch(opts: RunOptions<ZodTypeAny | undefined>): Promise<{ sources: number }> {
  if (!opts.research) return { sources: 0 };
  const candidates = await providerOrder(opts.task, opts.preferred);
  if (!candidates.length) throw new AiNotConfiguredError();
  const errors: string[] = [];
  for (const { adapter, researchModel } of candidates) {
    try {
      const r = await briefFor(adapter, researchModel, opts);
      return { sources: r.sources.length };
    } catch (e) {
      if (e instanceof ProviderRefusalError) throw e;
      errors.push(`${adapter.id}: ${e instanceof Error ? e.message : String(e)}`);
    }
  }
  throw new ProviderUnavailableError(candidates[0].adapter.id, `All AI providers failed (${errors.join(' | ')})`, false);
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
  opts = { ...opts, system: `${opts.system}\n\n${SPECIFICITY_RULES}` };

  const errors: string[] = [];
  for (const { adapter, model, researchModel } of candidates) {
    const t0 = Date.now();
    try {
      let runOpts = opts;
      let sources: WebSource[] = [];
      if (opts.research) {
        // Phase 1: deep research with live web search. Phase 2 (below): a fresh call that answers from the brief.
        // The brief is kept, so an answer cut off by the server's time limit resumes from it next time.
        const r1 = await briefFor(adapter, researchModel, opts as RunOptions<ZodTypeAny | undefined>);
        sources = r1.sources;
        const list = sources.map((s, i) => `${i + 1}. ${s.title ? `${s.title} — ` : ''}${s.url}`).join('\n');
        const brief = `## Research brief (live web research, ${new Date().toISOString().slice(0, 10)})\n${r1.brief || 'No findings were returned.'}\n\n## Sources retrieved\n${list || 'None.'}\n\n${GROUNDED_RULES}`;
        const user = typeof opts.user === 'string' ? [{ type: 'text' as const, text: opts.user }] : opts.user;
        runOpts = { ...opts, user: [...user, { type: 'text', text: brief }] };
      }
      const r = await runOnProvider(adapter, model, runOpts);
      const usage = r.usage;
      const output = opts.research ? (keepRetrievedSources(r.output, sources) as typeof r.output) : r.output;
      const latencyMs = Date.now() - t0;
      const costUsd = await costFor(r.model, usage.inputTokens, usage.outputTokens);
      await logRequest({ ...opts, provider: adapter.id, model: r.model, status: 'SUCCESS', usage, costUsd, latencyMs, output });
      return { ...r, output, usage, costUsd, latencyMs, sources };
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
