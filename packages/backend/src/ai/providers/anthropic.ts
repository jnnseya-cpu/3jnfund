import 'server-only';
import Anthropic from '@anthropic-ai/sdk';
import type { ConversationRequest, Conversation, ProviderAdapter, ToolResult, TurnResult, UserPart } from '../types';
import { ProviderRefusalError, ProviderUnavailableError } from '../types';

/**
 * Claude via the official Anthropic SDK (Messages API).
 * - Default model: claude-opus-5-5 (override with ANTHROPIC_MODEL or admin settings).
 * - Server-side refusal fallbacks are enabled (`fallbacks: "default"`), so a
 *   safety-classifier decline is retried by Anthropic on a suitable model.
 * - Effort controls depth; thinking is adaptive on this model.
 */
let client: Anthropic | null = null;
/** Top-level automatic caching (a request field the installed SDK's types may not list yet). */
const CACHE = { cache_control: { type: 'ephemeral' } };
/** Set if the API ever refuses the caching field: requests then go without it, so AI never stops working. */
let cacheRefused = false;
const isCacheRefusal = (e: unknown) =>
  e instanceof Anthropic.APIError && e.status === 400 && /cache_control|cache control/i.test(e.message);
const getClient = () => (client ??= new Anthropic({ maxRetries: 1, timeout: 240_000 }));

function mapError(e: unknown): never {
  if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError) {
    throw new ProviderUnavailableError('anthropic', 'Claude credentials were rejected.', true);
  }
  if (e instanceof Anthropic.RateLimitError) throw new ProviderUnavailableError('anthropic', 'Claude is rate limited.', true);
  if (e instanceof Anthropic.BadRequestError) throw new ProviderUnavailableError('anthropic', `Claude rejected the request: ${e.message}`, false);
  if (e instanceof Anthropic.APIConnectionError) throw new ProviderUnavailableError('anthropic', 'Could not reach Claude.', true);
  if (e instanceof Anthropic.APIError) throw new ProviderUnavailableError('anthropic', `Claude error ${e.status}`, true);
  throw e;
}

/** One message part as Claude expects it: text, an image, or a PDF document it reads directly. */
export const anthropicContent = (p: UserPart): Anthropic.Beta.BetaContentBlockParam =>
  p.type === 'text'
    ? { type: 'text', text: p.text }
    : p.type === 'document'
      ? { type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: p.data }, title: p.filename }
      : { type: 'image', source: { type: 'base64', media_type: p.mediaType, data: p.data } };

export const anthropicAdapter: ProviderAdapter = {
  id: 'anthropic',
  isConfigured: () => Boolean(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN),
  defaultModel: () => process.env.ANTHROPIC_MODEL || 'claude-opus-5-5',

  start(model: string, req: ConversationRequest): Conversation {
    const messages: Anthropic.Beta.BetaMessageParam[] = [
      {
        role: 'user',
        content: req.user.map(anthropicContent),
      },
    ];
    const custom: Anthropic.Beta.BetaToolUnion[] = (req.tools ?? []).map((t) => ({
      name: t.name,
      description: t.description,
      input_schema: t.parameters as Anthropic.Beta.BetaTool['input_schema'],
    }));
    // Live research: server-side web search and page fetching (dynamic filtering on current models).
    const research: Anthropic.Beta.BetaToolUnion[] = req.webSearch
      ? [
          { type: 'web_search_20260209', name: 'web_search', max_uses: req.webSearch.maxUses ?? 8 },
          { type: 'web_fetch_20260209', name: 'web_fetch', max_uses: Math.ceil((req.webSearch.maxUses ?? 8) / 2) },
        ]
      : [];
    const tools = [...custom, ...research];

    return {
      async next(toolResults?: ToolResult[]): Promise<TurnResult> {
        if (toolResults?.length) {
          // All results for one assistant turn go back in a single user message.
          messages.push({
            role: 'user',
            content: toolResults.map((r) => ({ type: 'tool_result', tool_use_id: r.id, content: r.output, is_error: r.isError })),
          });
        }
        let res!: Anthropic.Beta.BetaMessage;
        const usage = { inputTokens: 0, outputTokens: 0 };
        const sources: { url: string; title?: string }[] = [];
        // A long server-side search can pause the turn; send it back unchanged so the server resumes.
        for (let resumes = 0; resumes < 6; resumes++) {
        try {
          const send = (withCache: boolean) => getClient().beta.messages.create({
            model,
            max_tokens: req.maxTokens ?? 16000,
            system: req.system,
            messages,
            ...(tools?.length ? { tools } : {}),
            output_config: {
              effort: req.effort ?? 'medium',
              ...(req.jsonSchema ? { format: { type: 'json_schema' as const, schema: req.jsonSchema.schema } } : {}),
            },
            betas: ['server-side-fallback-2026-07-01'],
            fallbacks: 'default',
            // Automatic prompt caching: in multi-turn work (tools, research) every turn re-sends the same prompt;
            // cached input is billed at a small fraction of the normal price.
            ...((withCache ? CACHE : {}) as object),
          });
          try {
            res = await send(!cacheRefused);
          } catch (e) {
            if (cacheRefused || !isCacheRefusal(e)) throw e;
            console.warn('[ai] prompt caching refused by the API; continuing without it');
            cacheRefused = true;
            res = await send(false);
          }
        } catch (e) {
          mapError(e);
        }

        // Keep the full assistant content (including thinking and search blocks) for the next turn.
        messages.push({ role: 'assistant', content: res.content as Anthropic.Beta.BetaContentBlockParam[] });
        // Cost-equivalent input: cache writes cost 1.25x, cache reads about 0.1x (0.05x on 5.5 models).
        const u = res.usage as typeof res.usage & { cache_creation_input_tokens?: number | null; cache_read_input_tokens?: number | null };
        usage.inputTokens += res.usage.input_tokens + Math.round(1.25 * (u.cache_creation_input_tokens ?? 0) + 0.1 * (u.cache_read_input_tokens ?? 0));
        usage.outputTokens += res.usage.output_tokens;
        for (const block of res.content as unknown as { type: string; content?: unknown }[]) {
          if (block.type === 'web_search_tool_result' && Array.isArray(block.content)) {
            for (const r of block.content as { type?: string; url?: string; title?: string }[]) if (r.url) sources.push({ url: r.url, title: r.title });
          }
          if (block.type === 'web_fetch_tool_result') {
            const c = block.content as { url?: string; content?: { title?: string } } | undefined;
            if (c?.url) sources.push({ url: c.url, title: c.content?.title });
          }
        }
        if (res.stop_reason !== 'pause_turn') break;
        }

        if (res.stop_reason === 'refusal') throw new ProviderRefusalError('anthropic');

        const text = res.content.filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === 'text').map((b) => b.text).join('');
        const toolCalls = res.content
          .filter((b): b is Anthropic.Beta.BetaToolUseBlock => b.type === 'tool_use')
          .map((b) => ({ id: b.id, name: b.name, input: (b.input ?? {}) as Record<string, unknown> }));

        return {
          text,
          toolCalls,
          stop: res.stop_reason === 'tool_use' ? 'tool_use' : res.stop_reason === 'max_tokens' ? 'max_tokens' : 'end',
          usage,
          model: res.model,
          sources,
        };
      },
    };
  },
};
