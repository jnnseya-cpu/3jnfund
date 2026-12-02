import 'server-only';
import OpenAI from 'openai';
import type { ConversationRequest, Conversation, ProviderAdapter, ToolResult, TurnResult, UserPart } from '../types';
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

/** One message part as ChatGPT expects it: text, an image, or a PDF sent as a file. */
export const openaiContent = (p: UserPart): OpenAI.Responses.ResponseInputContent =>
  p.type === 'text'
    ? { type: 'input_text', text: p.text }
    : p.type === 'document'
      ? { type: 'input_file', filename: p.filename, file_data: `data:application/pdf;base64,${p.data}` }
      : { type: 'input_image', image_url: `data:${p.mediaType};base64,${p.data}`, detail: 'high' };

export const openaiAdapter: ProviderAdapter = {
  id: 'openai',
  isConfigured: () => Boolean(process.env.OPENAI_API_KEY),
  defaultModel: () => process.env.OPENAI_MODEL || 'gpt-5',

  start(model: string, req: ConversationRequest): Conversation {
    const input: OpenAI.Responses.ResponseInputItem[] = [
      {
        role: 'user',
        content: req.user.map(openaiContent),
      },
    ];
    const tools: OpenAI.Responses.Tool[] = [
      ...(req.tools ?? []).map((t): OpenAI.Responses.FunctionTool => ({ type: 'function', name: t.name, description: t.description, parameters: t.parameters, strict: false })),
      // Live research with OpenAI's hosted web search.
      ...(req.webSearch ? [{ type: 'web_search', search_context_size: 'high' } as OpenAI.Responses.WebSearchTool] : []),
    ];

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
            include: req.webSearch ? ['reasoning.encrypted_content', 'web_search_call.action.sources'] : ['reasoning.encrypted_content'],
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

        const sources: { url: string; title?: string }[] = [];
        for (const o of res.output as unknown as { type: string; action?: { sources?: { url?: string }[] }; content?: { annotations?: { type: string; url?: string; title?: string }[] }[] }[]) {
          if (o.type === 'web_search_call') for (const s of o.action?.sources ?? []) if (s.url) sources.push({ url: s.url });
          if (o.type === 'message') for (const c of o.content ?? []) for (const a of c.annotations ?? []) if (a.type === 'url_citation' && a.url) sources.push({ url: a.url, title: a.title });
        }

        return {
          sources,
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
