import 'server-only';
import { readFileSync } from 'node:fs';
import type { ConversationRequest, Conversation, ProviderAdapter, ToolResult, TurnResult } from '../types';

/**
 * TEST ONLY. A scripted provider used by the integration tests so agents can be
 * exercised without real API keys. Enabled with AI_FAKE_PROVIDER_FILE (a JSON
 * file mapping output-schema names to { tools?: string[], output: any }).
 * It refuses to activate when any real AI key is configured.
 */
type Fixture = Record<string, { tools?: { name: string; input?: Record<string, unknown> }[]; output: unknown }>;

export function fakeAdapterFromEnv(): ProviderAdapter | null {
  const file = process.env.AI_FAKE_PROVIDER_FILE;
  if (!file) return null;
  if (process.env.ANTHROPIC_API_KEY || process.env.OPENAI_API_KEY || process.env.GEMINI_API_KEY) {
    console.warn('[ai] AI_FAKE_PROVIDER_FILE ignored because real AI keys are set.');
    return null;
  }
  const fixtures = JSON.parse(readFileSync(file, 'utf8')) as Fixture;
  console.warn('[ai] Using the scripted TEST provider. Never enable this in production.');
  return {
    id: 'anthropic',
    isConfigured: () => true,
    defaultModel: () => 'fake-model',
    start(_model: string, req: ConversationRequest): Conversation {
      const name = req.jsonSchema?.name ?? 'text';
      const prefix = Object.keys(fixtures).filter((k) => name.startsWith(`${k}-`)).sort((a, b) => b.length - a.length)[0];
      const fx = fixtures[name] ?? (prefix ? fixtures[prefix] : undefined) ?? fixtures['*'];
      let turn = 0;
      return {
        async next(results?: ToolResult[]): Promise<TurnResult> {
          const usage = { inputTokens: 100, outputTokens: 50 };
          if (req.webSearch) {
            return {
              text: 'Key findings: test research brief built from scripted sources. Gaps: none for this test.',
              toolCalls: [],
              stop: 'end',
              usage,
              model: 'fake-model',
              sources: [{ url: 'https://example.org/market-report', title: 'Example market report' }, { url: 'https://example.org/regulator', title: 'Example regulator guidance' }],
            };
          }
          if (!fx) return { text: JSON.stringify({ error: `no fixture for ${name}` }), toolCalls: [], stop: 'end', usage, model: 'fake-model' };
          if (turn++ === 0 && fx.tools?.length && req.tools?.length) {
            return { text: '', toolCalls: fx.tools.map((t, i) => ({ id: `call_${i}`, name: t.name, input: t.input ?? {} })), stop: 'tool_use', usage, model: 'fake-model' };
          }
          const toolSummary = results?.map((r) => ({ tool: r.name, ok: !r.isError })) ?? [];
          const output = typeof fx.output === 'object' && fx.output && !Array.isArray(fx.output) ? { ...(fx.output as object), ...(toolSummary.length && name === 'text' ? { toolSummary } : {}) } : fx.output;
          return { text: typeof output === 'string' ? output : JSON.stringify(output), toolCalls: [], stop: 'end', usage, model: 'fake-model' };
        },
      };
    },
  };
}
