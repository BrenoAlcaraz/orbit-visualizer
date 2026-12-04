// Provider-agnostic contract for the AI engine (Knowledge Assistant, later the Feedback Engine).
// Nothing here knows about a specific vendor; implementations live in *.server.ts files.

export type ToolCall = {
  id: string;
  name: string;
  /** Raw JSON string produced by the model. Parse and validate before use. */
  arguments: string;
  /**
   * Opaque provider data that must be sent back unchanged with this call in the next turn
   * (e.g. Gemini thought signatures). Never inspect or edit it.
   */
  providerData?: Record<string, unknown>;
};

export type ChatMessage =
  | { role: "system"; content: string }
  | { role: "user"; content: string }
  | { role: "assistant"; content: string | null; toolCalls?: ToolCall[] }
  | { role: "tool"; toolCallId: string; content: string };

export type JsonSchema = Record<string, unknown>;

export type ToolDef = {
  name: string;
  description: string;
  /** JSON Schema of the arguments object. */
  parameters: JsonSchema;
};

export type ChatRequest = {
  messages: ChatMessage[];
  tools?: ToolDef[];
  /** Forces a JSON answer matching this schema (structured outputs). */
  responseSchema?: { name: string; schema: JsonSchema };
  temperature?: number;
  maxOutputTokens?: number;
  signal?: AbortSignal | undefined;
};

export type FinishReason = "stop" | "tool_calls" | "length" | "content_filter" | "other";

export type ChatResult = {
  content: string | null;
  toolCalls: ToolCall[];
  finishReason: FinishReason;
  usage: { inputTokens: number; outputTokens: number } | null;
  model: string;
};

export interface ChatProvider {
  /** Short id for logs, e.g. "foundry" or "gemini". */
  readonly name: string;
  /** "<provider>:<model>" of the embedding model. Stored with each vector; a change forces re-indexing. */
  readonly embeddingModelId: string;
  chat(request: ChatRequest): Promise<ChatResult>;
  /** One vector per input text, in the same order, each EMBEDDING_DIMENSIONS long. */
  embed(texts: string[], signal?: AbortSignal | undefined): Promise<number[][]>;
}

/** Fixed so kb_chunks.embedding keeps one size across providers. Re-index when switching provider. */
export const EMBEDDING_DIMENSIONS = 1536;

export type AiErrorCode =
  | "not_configured"
  | "auth"
  | "rate_limited"
  | "content_filtered"
  | "bad_request"
  | "timeout"
  | "upstream";

export class AiError extends Error {
  readonly code: AiErrorCode;
  readonly status: number | null;

  constructor(code: AiErrorCode, message: string, status: number | null = null) {
    super(message);
    this.name = "AiError";
    this.code = code;
    this.status = status;
  }
}
