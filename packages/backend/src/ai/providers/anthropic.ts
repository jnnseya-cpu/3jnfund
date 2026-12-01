import 'server-only';
import Anthropic from '@anthropic-ai/sdk';
import type { ConversationRequest, Conversation, ProviderAdapter, ToolResult, TurnResult } from '../types';
import { ProviderRefusalError, ProviderUnavailableError } from '../types';

/**
 * Claude via the official Anthropic SDK (Messages API).
 * - Default model: claude-opus-5-5 (override with ANTHROPIC_MODEL or admin settings).
 * - Server-side refusal fallbacks are enabled (`fallbacks: "default"`), so a
 *   safety-classifier decline is retried by Anthropic on a suitable model.
 * - Effort controls depth; thinking is adaptive on this model.
 */
let client: Anthropic | null = null;
const getClient = () => (client ??= new Anthropic({ maxRetries: 2, timeout: 120_000 }));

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

export const anthropicAdapter: ProviderAdapter = {
  id: 'anthropic',
  isConfigured: () => Boolean(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN),
  defaultModel: () => process.env.ANTHROPIC_MODEL || 'claude-opus-5-5',

  start(model: string, req: ConversationRequest): Conversation {
    const messages: Anthropic.Beta.BetaMessageParam[] = [
      {
        role: 'user',
        content: req.user.map((p): Anthropic.Beta.BetaContentBlockParam =>
          p.type === 'text'
            ? { type: 'text', text: p.text }
            : { type: 'image', source: { type: 'base64', media_type: p.mediaType, data: p.data } }
        ),
      },
    ];
    const tools: Anthropic.Beta.BetaTool[] | undefined = req.tools?.map((t) => ({
      name: t.name,
      description: t.description,
      input_schema: t.parameters as Anthropic.Beta.BetaTool['input_schema'],
    }));

    return {
      async next(toolResults?: ToolResult[]): Promise<TurnResult> {
        if (toolResults?.length) {
          // All results for one assistant turn go back in a single user message.
          messages.push({
            role: 'user',
            content: toolResults.map((r) => ({ type: 'tool_result', tool_use_id: r.id, content: r.output, is_error: r.isError })),
          });
        }
        let res: Anthropic.Beta.BetaMessage;
        try {
          res = await getClient().beta.messages.create({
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
          });
        } catch (e) {
          mapError(e);
        }

        // Keep the full assistant content (including thinking blocks) for the next turn.
        messages.push({ role: 'assistant', content: res.content as Anthropic.Beta.BetaContentBlockParam[] });

        if (res.stop_reason === 'refusal') throw new ProviderRefusalError('anthropic');

        const text = res.content.filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === 'text').map((b) => b.text).join('');
        const toolCalls = res.content
          .filter((b): b is Anthropic.Beta.BetaToolUseBlock => b.type === 'tool_use')
          .map((b) => ({ id: b.id, name: b.name, input: (b.input ?? {}) as Record<string, unknown> }));

        return {
          text,
          toolCalls,
          stop: res.stop_reason === 'tool_use' ? 'tool_use' : res.stop_reason === 'max_tokens' ? 'max_tokens' : 'end',
          usage: { inputTokens: res.usage.input_tokens, outputTokens: res.usage.output_tokens },
          model: res.model,
        };
      },
    };
  },
};
