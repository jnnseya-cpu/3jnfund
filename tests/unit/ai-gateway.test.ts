import { describe, it, expect, beforeEach } from 'vitest';
import { z } from 'zod';
import {
  runAi,
  toPortableSchema,
  __setAdaptersForTests,
  AiNotConfiguredError,
  ProviderRefusalError,
  ProviderUnavailableError,
  type ProviderAdapter,
  type ProviderId,
  type TurnResult,
  type ToolResult,
} from '@3jn/backend/ai/gateway';

type Script = (turn: number, toolResults?: ToolResult[]) => TurnResult | Error;

function fake(id: ProviderId, script: Script, configured = true): ProviderAdapter & { calls: number } {
  const a = {
    id,
    calls: 0,
    isConfigured: () => configured,
    defaultModel: () => `${id}-model`,
    start: () => {
      let turn = 0;
      return {
        next: async (results?: ToolResult[]) => {
          a.calls++;
          const r = script(turn++, results);
          if (r instanceof Error) throw r;
          return r;
        },
      };
    },
  };
  return a;
}

const turn = (text: string, extra: Partial<TurnResult> = {}): TurnResult => ({
  text,
  toolCalls: [],
  stop: 'end',
  usage: { inputTokens: 10, outputTokens: 5 },
  model: 'm',
  ...extra,
});

describe('portable JSON schema', () => {
  it('closes objects and strips constraints providers reject', () => {
    const s = toPortableSchema(z.object({ score: z.number().min(0).max(10), tags: z.array(z.string()).max(3), note: z.string().optional() }));
    expect(s.additionalProperties).toBe(false);
    const props = s.properties as Record<string, Record<string, unknown>>;
    expect(props.score).toEqual({ type: 'number' });
    expect(props.tags.maxItems).toBeUndefined();
    expect(s).not.toHaveProperty('$schema');
  });
});

describe('routing and failover', () => {
  beforeEach(() => {
    process.env.DATABASE_URL = '';
  });

  it('fails over to the next provider when one is down', async () => {
    const a = fake('anthropic', () => new ProviderUnavailableError('anthropic', 'down'));
    const o = fake('openai', () => turn('hello from openai'));
    const g = fake('gemini', () => turn('never'));
    __setAdaptersForTests({ anthropic: a, openai: o, gemini: g });
    const r = await runAi({ task: 't', system: 's', user: 'hi' });
    expect(r.provider).toBe('openai');
    expect(r.output).toBe('hello from openai');
    expect(g.calls).toBe(0);
  });

  it('skips providers without keys and honours a preferred order', async () => {
    const a = fake('anthropic', () => turn('a'), false);
    const o = fake('openai', () => turn('o'));
    const g = fake('gemini', () => turn('g'));
    __setAdaptersForTests({ anthropic: a, openai: o, gemini: g });
    const r = await runAi({ task: 't', system: 's', user: 'hi', preferred: ['gemini', 'openai'] });
    expect(r.provider).toBe('gemini');
    expect(a.calls).toBe(0);
  });

  it('does not route a safety refusal to another provider', async () => {
    const a = fake('anthropic', () => new ProviderRefusalError('anthropic'));
    const o = fake('openai', () => turn('o'));
    __setAdaptersForTests({ anthropic: a, openai: o, gemini: fake('gemini', () => turn('g')) });
    await expect(runAi({ task: 't', system: 's', user: 'hi' })).rejects.toBeInstanceOf(ProviderRefusalError);
    expect(o.calls).toBe(0);
  });

  it('reports clearly when no provider is configured', async () => {
    __setAdaptersForTests({ anthropic: fake('anthropic', () => turn(''), false), openai: fake('openai', () => turn(''), false), gemini: fake('gemini', () => turn(''), false) });
    await expect(runAi({ task: 't', system: 's', user: 'hi' })).rejects.toBeInstanceOf(AiNotConfiguredError);
  });
});

describe('agent loop', () => {
  const Out = z.object({ total: z.number(), verdict: z.enum(['ok', 'bad']) });

  it('calls tools, feeds results back, and validates the final JSON', async () => {
    let seen: ToolResult[] | undefined;
    const a = fake('anthropic', (n, results) => {
      if (n === 0) return turn('', { stop: 'tool_use', toolCalls: [{ id: 'c1', name: 'add', input: { a: 2, b: 3 } }, { id: 'c2', name: 'missing', input: {} }] });
      seen = results;
      return turn('{"total": 5, "verdict": "ok"}');
    });
    __setAdaptersForTests({ anthropic: a });
    const r = await runAi({
      task: 'agent:test',
      system: 's',
      user: 'add',
      output: Out,
      tools: [{ name: 'add', description: 'adds', parameters: { type: 'object', properties: {} }, run: async (i) => Number(i.a) + Number(i.b) }],
    });
    expect(r.output).toEqual({ total: 5, verdict: 'ok' });
    expect(seen?.find((x) => x.id === 'c1')?.output).toBe('5');
    expect(seen?.find((x) => x.id === 'c2')?.isError).toBe(true);
    expect(r.steps.map((s) => [s.tool, s.ok]).sort()).toEqual([['add', true], ['missing', false]]);
    expect(r.usage).toEqual({ inputTokens: 20, outputTokens: 10 });
  });

  it('repairs invalid structured output once', async () => {
    let starts = 0;
    const a: ProviderAdapter = {
      id: 'anthropic',
      isConfigured: () => true,
      defaultModel: () => 'm',
      start: () => {
        starts++;
        const first = starts === 1;
        return { next: async () => turn(first ? '{"total": "five"}' : '```json\n{"total": 5, "verdict": "bad"}\n```') };
      },
    };
    __setAdaptersForTests({ anthropic: a });
    const r = await runAi({ task: 't', system: 's', user: 'x', output: Out, preferred: ['anthropic'] });
    expect(r.output.verdict).toBe('bad');
    expect(starts).toBe(2);
  });

  it('stops an agent that loops forever', async () => {
    const a = fake('anthropic', () => turn('', { stop: 'tool_use', toolCalls: [{ id: 'x', name: 'noop', input: {} }] }));
    __setAdaptersForTests({ anthropic: a, openai: fake('openai', () => turn(''), false), gemini: fake('gemini', () => turn(''), false) });
    await expect(
      runAi({ task: 't', system: 's', user: 'x', maxTurns: 3, tools: [{ name: 'noop', description: '', parameters: { type: 'object' }, run: async () => 'ok' }] })
    ).rejects.toThrow(/All AI providers failed/);
    expect(a.calls).toBe(4);
  });
});

import { levelForScore, scoreFromDimensions } from '@3jn/backend/risk';

describe('risk scoring', () => {
  const keys = ['business', 'financial', 'market', 'team', 'execution', 'jurisdiction', 'terms', 'liquidity'];
  it('derives the level from scores by fixed rules', () => {
    expect(levelForScore(0)).toBe('LOWER');
    expect(levelForScore(35)).toBe('MODERATE');
    expect(levelForScore(55)).toBe('HIGH');
    expect(levelForScore(75)).toBe('VERY_HIGH');
  });
  it('lets one severe weakness raise the score, but not universal illiquidity', () => {
    const calm = scoreFromDimensions([2, 2, 2, 2, 2, 2, 2, 5], keys);
    const oneBad = scoreFromDimensions([2, 2, 2, 2, 5, 2, 2, 5], keys);
    expect(levelForScore(calm)).toBe('LOWER');
    expect(levelForScore(oneBad)).toBe('HIGH');
    expect(oneBad).toBeGreaterThan(calm + 15);
    expect(scoreFromDimensions([5, 5, 5, 5, 5, 5, 5, 5], keys)).toBe(100);
    expect(scoreFromDimensions([1, 1, 1, 1, 1, 1, 1, 1], keys)).toBe(0);
  });
});

import { payoutSplit, raiseSucceeded } from '@3jn/backend/lifecycle';

describe('funding lifecycle money rules', () => {
  it('pays a fully funded founder exactly what they asked for', () => {
    // Founder asked for 100,000; target = 105,000 (5% success fee built in).
    expect(payoutSplit(105_000)).toEqual({ gross: 105_000, successFee: 5_000, net: 100_000 });
  });
  it('applies the same proportion to a partial raise', () => {
    expect(payoutSplit(52_500)).toEqual({ gross: 52_500, successFee: 2_500, net: 50_000 });
  });
  it('succeeds at the founder minimum when set, otherwise only at the full target', () => {
    expect(raiseSucceeded({ raisedAmount: 6_000, fundingTarget: 10_500, minimumFundingThreshold: 5_000 })).toBe(true);
    expect(raiseSucceeded({ raisedAmount: 4_999, fundingTarget: 10_500, minimumFundingThreshold: 5_000 })).toBe(false);
    expect(raiseSucceeded({ raisedAmount: 10_499, fundingTarget: 10_500, minimumFundingThreshold: 0 })).toBe(false);
    expect(raiseSucceeded({ raisedAmount: 10_500, fundingTarget: 10_500, minimumFundingThreshold: 0 })).toBe(true);
  });
});
