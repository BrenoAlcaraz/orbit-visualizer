// Shared client for OpenAI-compatible HTTP APIs (Microsoft Foundry v1, Gemini's compatibility layer).
// Standard fetch only, so it runs on any server runtime.

import {
  AiError,
  EMBEDDING_DIMENSIONS,
  type ChatMessage,
  type ChatProvider,
  type ChatRequest,
  type ChatResult,
  type FinishReason,
  type ToolCall,
} from "./provider";

export type OpenAICompatibleConfig = {
  name: string;
  /** Base URL ending before /chat/completions, without a trailing slash. */
  baseUrl: string;
  chatModel: string;
  embedModel: string;
  /** Returns the auth headers for one request (allows token refresh). */
  authHeaders: () => Promise<Record<string, string>>;
  /** Name of the output-token limit field: Foundry uses max_completion_tokens, Gemini max_tokens. */
  maxTokensParam?: "max_completion_tokens" | "max_tokens";
  timeoutMs?: number;
  maxRetries?: number;
  embedBatchSize?: number;
};

type WireToolCall = {
  id?: string;
  type?: string;
  function?: { name?: string; arguments?: string };
  /** Gemini puts thought signatures here; they must be echoed back. */
  extra_content?: Record<string, unknown>;
};

const RETRYABLE = new Set([408, 429, 500, 502, 503, 504]);

export class OpenAICompatibleProvider implements ChatProvider {
  readonly name: string;
  readonly embeddingModelId: string;
  private readonly cfg: Required<Omit<OpenAICompatibleConfig, "name">>;

  constructor(cfg: OpenAICompatibleConfig) {
    this.name = cfg.name;
    this.embeddingModelId = `${cfg.name}:${cfg.embedModel}`;
    this.cfg = {
      baseUrl: cfg.baseUrl.replace(/\/+$/, ""),
      chatModel: cfg.chatModel,
      embedModel: cfg.embedModel,
      authHeaders: cfg.authHeaders,
      maxTokensParam: cfg.maxTokensParam ?? "max_completion_tokens",
      timeoutMs: cfg.timeoutMs ?? 60_000,
      maxRetries: cfg.maxRetries ?? 2,
      embedBatchSize: cfg.embedBatchSize ?? 64,
    };
  }

  async chat(req: ChatRequest): Promise<ChatResult> {
    const body: Record<string, unknown> = {
      model: this.cfg.chatModel,
      messages: req.messages.map(toWireMessage),
    };
    if (req.tools?.length) {
      body["tools"] = req.tools.map((t) => ({
        type: "function",
        function: { name: t.name, description: t.description, parameters: t.parameters },
      }));
    }
    if (req.responseSchema) {
      body["response_format"] = {
        type: "json_schema",
        json_schema: {
          name: req.responseSchema.name,
          schema: req.responseSchema.schema,
          strict: true,
        },
      };
    }
    if (req.temperature !== undefined) body["temperature"] = req.temperature;
    if (req.maxOutputTokens !== undefined) body[this.cfg.maxTokensParam] = req.maxOutputTokens;

    const json = (await this.post("/chat/completions", body, req.signal)) as {
      model?: string;
      choices?: {
        finish_reason?: string;
        message?: { content?: string | null; tool_calls?: WireToolCall[] };
      }[];
      usage?: { prompt_tokens?: number; completion_tokens?: number };
    };

    const choice = json.choices?.[0];
    if (!choice) throw new AiError("upstream", `${this.name}: response has no choices`);
    const finishReason = toFinishReason(choice.finish_reason);
    if (finishReason === "content_filter") {
      throw new AiError("content_filtered", `${this.name}: answer blocked by content filter`);
    }

    const toolCalls: ToolCall[] = (choice.message?.tool_calls ?? []).map((c, i) => ({
      id: c.id || `call_${i}`,
      name: c.function?.name ?? "",
      arguments: c.function?.arguments ?? "{}",
      ...(c.extra_content ? { providerData: { extra_content: c.extra_content } } : {}),
    }));

    return {
      content: choice.message?.content ?? null,
      toolCalls,
      finishReason: toolCalls.length ? "tool_calls" : finishReason,
      usage: json.usage
        ? {
            inputTokens: json.usage.prompt_tokens ?? 0,
            outputTokens: json.usage.completion_tokens ?? 0,
          }
        : null,
      model: json.model ?? this.cfg.chatModel,
    };
  }

  async embed(texts: string[], signal?: AbortSignal | undefined): Promise<number[][]> {
    const out: number[][] = [];
    for (let start = 0; start < texts.length; start += this.cfg.embedBatchSize) {
      const batch = texts.slice(start, start + this.cfg.embedBatchSize);
      const json = (await this.post(
        "/embeddings",
        { model: this.cfg.embedModel, input: batch, dimensions: EMBEDDING_DIMENSIONS },
        signal,
      )) as { data?: { index?: number; embedding?: number[] }[] };

      const rows = [...(json.data ?? [])].sort((a, b) => (a.index ?? 0) - (b.index ?? 0));
      if (rows.length !== batch.length) {
        throw new AiError(
          "upstream",
          `${this.name}: expected ${batch.length} embeddings, got ${rows.length}`,
        );
      }
      for (const row of rows) {
        const v = row.embedding ?? [];
        if (v.length !== EMBEDDING_DIMENSIONS) {
          throw new AiError(
            "bad_request",
            `${this.name}: embedding has ${v.length} dimensions, expected ${EMBEDDING_DIMENSIONS}`,
          );
        }
        out.push(normalize(v));
      }
    }
    return out;
  }

  private async post(path: string, body: unknown, signal?: AbortSignal): Promise<unknown> {
    const url = `${this.cfg.baseUrl}${path}`;
    for (let attempt = 0; ; attempt++) {
      const timeout = AbortSignal.timeout(this.cfg.timeoutMs);
      const combined = signal ? AbortSignal.any([signal, timeout]) : timeout;
      let res: Response;
      try {
        res = await fetch(url, {
          method: "POST",
          headers: { "Content-Type": "application/json", ...(await this.cfg.authHeaders()) },
          body: JSON.stringify(body),
          signal: combined,
        });
      } catch (err) {
        if (signal?.aborted) throw err;
        if (timeout.aborted) {
          if (attempt < this.cfg.maxRetries) continue;
          throw new AiError("timeout", `${this.name}: request timed out`);
        }
        if (attempt < this.cfg.maxRetries) {
          await sleep(backoffMs(attempt, null), signal);
          continue;
        }
        throw new AiError("upstream", `${this.name}: network error (${(err as Error).message})`);
      }

      if (res.ok) return res.json();

      const detail = await readError(res);
      if (RETRYABLE.has(res.status) && attempt < this.cfg.maxRetries) {
        await sleep(backoffMs(attempt, res.headers.get("retry-after")), signal);
        continue;
      }
      throw toAiError(this.name, res.status, detail);
    }
  }
}

function toWireMessage(m: ChatMessage): Record<string, unknown> {
  switch (m.role) {
    case "system":
    case "user":
      return { role: m.role, content: m.content };
    case "assistant":
      return {
        role: "assistant",
        content: m.content,
        ...(m.toolCalls?.length
          ? {
              tool_calls: m.toolCalls.map((c) => ({
                ...c.providerData,
                id: c.id,
                type: "function",
                function: { name: c.name, arguments: c.arguments },
              })),
            }
          : {}),
      };
    case "tool":
      return { role: "tool", tool_call_id: m.toolCallId, content: m.content };
  }
}

function toFinishReason(raw: string | undefined): FinishReason {
  switch (raw) {
    case "stop":
    case "tool_calls":
    case "length":
    case "content_filter":
      return raw;
    default:
      return "other";
  }
}

function toAiError(name: string, status: number, detail: string): AiError {
  const msg = `${name}: HTTP ${status}${detail ? ` (${detail})` : ""}`;
  if (status === 401 || status === 403) return new AiError("auth", msg, status);
  if (status === 429) return new AiError("rate_limited", msg, status);
  if (status === 400 && /content[_ ]?filter|content management policy|safety/i.test(detail)) {
    return new AiError("content_filtered", msg, status);
  }
  if (status >= 400 && status < 500) return new AiError("bad_request", msg, status);
  return new AiError("upstream", msg, status);
}

async function readError(res: Response): Promise<string> {
  let text = "";
  try {
    text = await res.text();
  } catch {
    return "";
  }
  try {
    // Gemini sometimes wraps the error in an array.
    const parsed: unknown = JSON.parse(text);
    const root = (Array.isArray(parsed) ? parsed[0] : parsed) as { error?: unknown } | undefined;
    const e = root?.error;
    if (typeof e === "string") return e.slice(0, 300);
    if (e && typeof e === "object") {
      const { code, message } = e as { code?: unknown; message?: unknown };
      if (typeof message === "string") {
        return `${code !== undefined ? `${String(code)}: ` : ""}${message}`.slice(0, 300);
      }
    }
  } catch {
    /* not JSON */
  }
  return text.slice(0, 300);
}

function backoffMs(attempt: number, retryAfter: string | null): number {
  const seconds = retryAfter ? Number(retryAfter) : NaN;
  if (Number.isFinite(seconds) && seconds >= 0) return Math.min(seconds * 1000, 30_000);
  return Math.min(500 * 2 ** attempt + Math.random() * 250, 8_000);
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(resolve, ms);
    signal?.addEventListener(
      "abort",
      () => {
        clearTimeout(t);
        reject(signal.reason);
      },
      { once: true },
    );
  });
}

function normalize(v: number[]): number[] {
  const norm = Math.sqrt(v.reduce((s, x) => s + x * x, 0));
  return norm > 0 ? v.map((x) => x / norm) : v;
}
