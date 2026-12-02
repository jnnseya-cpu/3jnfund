import 'server-only';
import { GoogleGenAI, ApiError, FinishReason, type Content, type Part } from '@google/genai';
import type { ConversationRequest, Conversation, ProviderAdapter, ToolResult, TurnResult, UserPart } from '../types';
import { ProviderRefusalError, ProviderUnavailableError } from '../types';

/**
 * Gemini via the official Google Gen AI SDK.
 * - Model is set with GEMINI_MODEL or admin settings.
 * - The model's full turn (including thought signatures) is replayed so
 *   multi-step tool use keeps its reasoning context.
 */
let client: GoogleGenAI | null = null;
const apiKey = () => process.env.GEMINI_API_KEY || process.env.GOOGLE_GENAI_API_KEY;
const getClient = () => (client ??= new GoogleGenAI({ apiKey: apiKey() }));

function mapError(e: unknown): never {
  if (e instanceof ApiError) {
    if (e.status === 400) throw new ProviderUnavailableError('gemini', `Gemini rejected the request: ${e.message}`, false);
    throw new ProviderUnavailableError('gemini', `Gemini error ${e.status}`, true);
  }
  throw new ProviderUnavailableError('gemini', 'Could not reach Gemini.', true);
}

/** One message part as Gemini expects it: text, or inline data (images and PDFs alike). */
export const geminiPart = (p: UserPart): Part => (p.type === 'text' ? { text: p.text } : { inlineData: { mimeType: p.mediaType, data: p.data } });

export const geminiAdapter: ProviderAdapter = {
  id: 'gemini',
  isConfigured: () => Boolean(apiKey()),
  defaultModel: () => process.env.GEMINI_MODEL || 'gemini-2.5-pro',

  start(model: string, req: ConversationRequest): Conversation {
    const contents: Content[] = [
      {
        role: 'user',
        parts: req.user.map(geminiPart),
      },
    ];
    const functionDeclarations = req.tools?.map((t) => ({ name: t.name, description: t.description, parametersJsonSchema: t.parameters }));

    return {
      async next(toolResults?: ToolResult[]): Promise<TurnResult> {
        if (toolResults?.length) {
          contents.push({
            role: 'user',
            parts: toolResults.map((r) => ({
              functionResponse: { id: r.id, name: r.name, response: r.isError ? { error: r.output } : { output: r.output } },
            })),
          });
        }
        let res;
        try {
          res = await getClient().models.generateContent({
            model,
            contents,
            config: {
              systemInstruction: req.system,
              maxOutputTokens: req.maxTokens ?? 16000,
              // Live research is grounded in Google Search; it is never combined with function calling here.
              ...(functionDeclarations?.length ? { tools: [{ functionDeclarations }] } : req.webSearch ? { tools: [{ googleSearch: {} }] } : {}),
              // Gemini cannot combine function calling with a forced JSON response, so
              // the JSON format is applied only on turns without tools.
              ...(req.jsonSchema && !functionDeclarations?.length && !req.webSearch
                ? { responseMimeType: 'application/json', responseJsonSchema: req.jsonSchema.schema }
                : {}),
            },
          });
        } catch (e) {
          mapError(e);
        }

        const candidate = res.candidates?.[0];
        if (!candidate || candidate.finishReason === FinishReason.SAFETY || candidate.finishReason === FinishReason.PROHIBITED_CONTENT) {
          throw new ProviderRefusalError('gemini');
        }
        if (candidate.content) contents.push(candidate.content);

        const calls = res.functionCalls ?? [];
        const toolCalls = calls.map((c, i) => ({ id: c.id ?? `${c.name}-${contents.length}-${i}`, name: c.name ?? '', input: (c.args ?? {}) as Record<string, unknown> }));
        const sources = (candidate.groundingMetadata?.groundingChunks ?? []).flatMap((g) => (g.web?.uri ? [{ url: g.web.uri, title: g.web.title }] : []));
        return {
          sources,
          text: toolCalls.length ? '' : res.text ?? '',
          toolCalls,
          stop: toolCalls.length ? 'tool_use' : candidate.finishReason === FinishReason.MAX_TOKENS ? 'max_tokens' : 'end',
          usage: {
            inputTokens: res.usageMetadata?.promptTokenCount ?? 0,
            outputTokens: (res.usageMetadata?.candidatesTokenCount ?? 0) + (res.usageMetadata?.thoughtsTokenCount ?? 0),
          },
          model: res.modelVersion ?? model,
        };
      },
    };
  },
};
