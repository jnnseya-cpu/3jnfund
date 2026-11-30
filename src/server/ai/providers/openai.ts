import 'server-only';
import OpenAI from 'openai';
import type { ConversationRequest, Conversation, ProviderAdapter, ToolResult, TurnResult } from '../types';
import { ProviderRefusalError, ProviderUnavailableError } from '../types';

/**
 * ChatGPT models via the official OpenAI SDK (Responses API).
 * - Model is set with OPENAI_MODEL or admin settings.
 * - `store: false` so prompts (which can include KYC data) are not kept for
 *   later retrieval; encrypted reasoning is carried between turns instead.
 */
let client: OpenAI | null = null;
const getClient = () => (client ??= new OpenAI({ maxRetries: 2, timeout: 120_000 }));

const isReasoningModel = (m: string) => /^(gpt-5|o\d)/i.test(m);

function mapError(e: unknown): never {
  if (e instanceof OpenAI.AuthenticationError || e instanceof OpenAI.PermissionDeniedError) {
    throw new ProviderUnavailableError('openai', 'OpenAI credentials were rejected.', true);
  }
  if (e instanceof OpenAI.RateLimitError) throw new ProviderUnavailableError('openai', 'OpenAI is rate limited.', true);
  if (e instanceof OpenAI.BadRequestError) throw new ProviderUnavailableError('openai', `OpenAI rejected the request: ${e.message}`, false);
  if (e instanceof OpenAI.APIConnectionError) throw new ProviderUnavailableError('openai', 'Could not reach OpenAI.', true);
  if (e instanceof OpenAI.APIError) throw new ProviderUnavailableError('openai', `OpenAI error ${e.status}`, true);
  throw e;
}

export const openaiAdapter: ProviderAdapter = {
  id: 'openai',
  isConfigured: () => Boolean(process.env.OPENAI_API_KEY),
  defaultModel: () => process.env.OPENAI_MODEL || 'gpt-5',

  start(model: string, req: ConversationRequest): Conversation {
    const input: OpenAI.Responses.ResponseInputItem[] = [
      {
        role: 'user',
        content: req.user.map((p): OpenAI.Responses.ResponseInputContent =>
          p.type === 'text'
            ? { type: 'input_text', text: p.text }
            : { type: 'input_image', image_url: `data:${p.mediaType};base64,${p.data}`, detail: 'high' }
        ),
      },
    ];
    const tools: OpenAI.Responses.FunctionTool[] | undefined = req.tools?.map((t) => ({
      type: 'function',
      name: t.name,
      description: t.description,
      parameters: t.parameters,
      strict: false,
    }));

    return {
      async next(toolResults?: ToolResult[]): Promise<TurnResult> {
        for (const r of toolResults ?? []) {
          input.push({ type: 'function_call_output', call_id: r.id, output: r.output });
        }
        let res: OpenAI.Responses.Response;
        try {
          res = await getClient().responses.create({
            model,
            instructions: req.system,
            input,
            store: false,
            include: ['reasoning.encrypted_content'],
            max_output_tokens: req.maxTokens ?? 16000,
            ...(tools?.length ? { tools } : {}),
            ...(isReasoningModel(model) ? { reasoning: { effort: req.effort ?? 'medium' } } : {}),
            ...(req.jsonSchema
              ? { text: { format: { type: 'json_schema' as const, name: req.jsonSchema.name, schema: req.jsonSchema.schema, strict: false } } }
              : {}),
          });
        } catch (e) {
          mapError(e);
        }

        // Replay the model's output items (messages, reasoning, function calls) on the next turn.
        input.push(...(res.output as unknown as OpenAI.Responses.ResponseInputItem[]));

        const refused = res.output.some(
          (o) => o.type === 'message' && o.content.some((c) => c.type === 'refusal')
        );
        if (refused) throw new ProviderRefusalError('openai');

        const toolCalls = res.output
          .filter((o): o is OpenAI.Responses.ResponseFunctionToolCall => o.type === 'function_call')
          .map((o) => {
            let parsed: Record<string, unknown> = {};
            try {
              parsed = JSON.parse(o.arguments || '{}');
            } catch {
              parsed = { __invalid_json: o.arguments };
            }
            return { id: o.call_id, name: o.name, input: parsed };
          });

        return {
          text: res.output_text ?? '',
          toolCalls,
          stop: toolCalls.length ? 'tool_use' : res.status === 'incomplete' ? 'max_tokens' : 'end',
          usage: { inputTokens: res.usage?.input_tokens ?? 0, outputTokens: res.usage?.output_tokens ?? 0 },
          model: res.model,
        };
      },
    };
  },
};
