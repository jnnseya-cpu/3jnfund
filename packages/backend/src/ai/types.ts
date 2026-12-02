/**
 * Provider-neutral types for the AI gateway. Each provider adapter translates
 * these into its own SDK's native request/response format.
 */

export type ProviderId = 'anthropic' | 'openai' | 'gemini';

export const PROVIDER_LABELS: Record<ProviderId, string> = {
  anthropic: 'Claude (Anthropic)',
  openai: 'ChatGPT (OpenAI)',
  gemini: 'Gemini (Google)',
};

export type Effort = 'low' | 'medium' | 'high';

export type UserPart =
  | { type: 'text'; text: string }
  | { type: 'image'; mediaType: 'image/jpeg' | 'image/png' | 'image/webp'; data: string /* base64 */ }
  /** A PDF the model reads directly (scanned passports, statements). */
  | { type: 'document'; mediaType: 'application/pdf'; data: string /* base64 */; filename: string };

export interface ToolDef {
  name: string;
  description: string;
  /** JSON Schema for the tool input (object). */
  parameters: Record<string, unknown>;
}

export interface ToolCall {
  id: string;
  name: string;
  input: Record<string, unknown>;
}

export interface ToolResult {
  id: string;
  name: string;
  /** JSON-serialisable result, or an error message. */
  output: string;
  isError?: boolean;
}

export interface Usage {
  inputTokens: number;
  outputTokens: number;
}

export type StopReason = 'end' | 'tool_use' | 'max_tokens' | 'refusal';

export interface TurnResult {
  text: string;
  toolCalls: ToolCall[];
  stop: StopReason;
  usage: Usage;
  /** The model that actually served the turn (may differ if a provider-side fallback ran). */
  model: string;
  /** Pages retrieved by provider-side web search during this turn. */
  sources?: WebSource[];
}

export interface ConversationRequest {
  system: string;
  /** The first user message (text and optional images). */
  user: UserPart[];
  tools?: ToolDef[];
  /** When set, the final answer must be JSON matching this schema. */
  jsonSchema?: { name: string; schema: Record<string, unknown> };
  effort?: Effort;
  maxTokens?: number;
  /** Let the model search the live web (and read pages where the provider supports it). Not combined with jsonSchema. */
  webSearch?: { maxUses?: number };
}

/** A web page the model actually retrieved while researching. */
export interface WebSource {
  url: string;
  title?: string;
}

/** A live conversation with one provider; it keeps the native message history. */
export interface Conversation {
  /** Sends the next turn: no argument for the first turn, tool results afterwards. */
  next(toolResults?: ToolResult[]): Promise<TurnResult>;
}

export interface ProviderAdapter {
  id: ProviderId;
  isConfigured(): boolean;
  defaultModel(): string;
  start(model: string, req: ConversationRequest): Conversation;
}

/** Errors that mean "try the next provider". */
export class ProviderUnavailableError extends Error {
  constructor(public provider: ProviderId, message: string, public retryable = true) {
    super(message);
  }
}

/** The model declined for safety reasons. Not retried on another provider. */
export class ProviderRefusalError extends Error {
  constructor(public provider: ProviderId, message = 'The AI model declined this request.') {
    super(message);
  }
}
