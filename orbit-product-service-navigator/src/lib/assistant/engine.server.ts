// Assistant engine: tool-calling loop over a ChatProvider, then server-side grounding of the answer.
// Decisions D-07, D-17, D-19, D-20, D-21 (psrVisualizerChatBotDecisions.md).

import type { SupabaseClient } from "@supabase/supabase-js";
import { AiError, type ChatMessage, type ChatProvider, type ToolCall } from "@/lib/ai/provider";
import {
  CATALOG_TOOLS,
  collectItemIds,
  loadCatalog,
  type CatalogSnapshot,
  type Db,
  type ToolImpl,
} from "./catalog-tools.server";
import { SEARCH_KNOWLEDGE_DEF, searchKnowledge, type KbHit } from "./knowledge-tools.server";
import { FINISH_NOW, PROMPT_VERSION, SYSTEM_PROMPT } from "./prompts";

export const MAX_MODEL_CALLS = 6;
const MAX_TOOL_RESULT_CHARS = 12_000;
const MAX_ITEMS_RETURNED = 25;

export type HistoryTurn = { role: "user" | "assistant"; text: string };

export type AssistantInput = {
  question: string;
  history: HistoryTurn[];
  selectedItemId?: string | undefined;
};

export type Citation = {
  n: number;
  id: string;
  doc_id: string;
  doc_title: string;
  section: string;
  source: string;
};

export type AssistantAnswer = {
  answer: string;
  citations: Citation[];
  item_ids: string[];
  focus_id: string | null;
  meta: {
    prompt_version: string;
    provider: string;
    model_calls: number;
    tools: string[];
    input_tokens: number;
    output_tokens: number;
  };
};

export type EngineDeps = {
  provider: ChatProvider;
  db: Db;
  /** Cache key for the catalog snapshot (the user id). */
  userKey: string;
  signal?: AbortSignal | undefined;
};

export async function runAssistant(
  input: AssistantInput,
  deps: EngineDeps,
): Promise<AssistantAnswer> {
  let snapshot: Promise<CatalogSnapshot> | null = null;
  const catalog = () => (snapshot ??= loadCatalog(deps.db, deps.userKey));

  const seenItems = new Set<string>();
  const seenKb = new Map<string, KbHit>();
  const toolsUsed: string[] = [];
  const usage = { input: 0, output: 0 };

  const toolImpls = new Map<string, ToolImpl["run"] | "knowledge">([
    ...CATALOG_TOOLS.map((t) => [t.def.name, t.run] as const),
    [SEARCH_KNOWLEDGE_DEF.name, "knowledge"],
  ]);
  const tools = [...CATALOG_TOOLS.map((t) => t.def), SEARCH_KNOWLEDGE_DEF];

  const messages: ChatMessage[] = [
    { role: "system", content: SYSTEM_PROMPT },
    ...input.history.map((h): ChatMessage => ({ role: h.role, content: h.text })),
    { role: "user", content: userTurn(input) },
  ];

  let final: string | null = null;
  let calls = 0;
  while (calls < MAX_MODEL_CALLS) {
    const lastCall = calls === MAX_MODEL_CALLS - 1;
    if (lastCall) messages.push({ role: "user", content: FINISH_NOW });
    const res = await deps.provider.chat({
      messages,
      tools,
      temperature: 0.2,
      maxOutputTokens: 4096,
      signal: deps.signal,
    });
    calls++;
    usage.input += res.usage?.inputTokens ?? 0;
    usage.output += res.usage?.outputTokens ?? 0;

    if (!res.toolCalls.length) {
      final = res.content?.trim() || null;
      break;
    }
    if (lastCall) break;

    messages.push({ role: "assistant", content: res.content, toolCalls: res.toolCalls });
    for (const call of res.toolCalls) {
      toolsUsed.push(call.name);
      const output = await runTool(call, toolImpls, { catalog, deps, seenItems, seenKb });
      messages.push({ role: "tool", toolCallId: call.id, content: output });
    }
  }

  if (!final) throw new AiError("upstream", "assistant: no final answer within the call limit");

  const grounded = ground(final, seenItems, seenKb);
  return {
    ...grounded,
    meta: {
      prompt_version: PROMPT_VERSION,
      provider: deps.provider.name,
      model_calls: calls,
      tools: toolsUsed,
      input_tokens: usage.input,
      output_tokens: usage.output,
    },
  };
}

function userTurn(input: AssistantInput): string {
  const ctx = input.selectedItemId
    ? `\n\n(Context: the item currently selected in the workspace has id "${input.selectedItemId}".)`
    : "";
  return `${input.question}${ctx}`;
}

async function runTool(
  call: ToolCall,
  impls: Map<string, ToolImpl["run"] | "knowledge">,
  state: {
    catalog: () => Promise<CatalogSnapshot>;
    deps: EngineDeps;
    seenItems: Set<string>;
    seenKb: Map<string, KbHit>;
  },
): Promise<string> {
  const impl = impls.get(call.name);
  if (!impl) return JSON.stringify({ error: `Unknown tool "${call.name}"` });
  let args: unknown;
  try {
    args = JSON.parse(call.arguments || "{}");
  } catch {
    return JSON.stringify({ error: "Arguments are not valid JSON" });
  }
  try {
    let result: unknown;
    if (impl === "knowledge") {
      result = await searchKnowledge(args, {
        db: state.deps.db as unknown as SupabaseClient,
        provider: state.deps.provider,
        signal: state.deps.signal,
      });
      for (const hit of (result as { results: KbHit[] }).results) state.seenKb.set(hit.handle, hit);
    } else {
      result = await impl(args, { catalog: state.catalog });
      collectItemIds(result, (await state.catalog()).byId, state.seenItems);
    }
    const text = JSON.stringify(result);
    return text.length > MAX_TOOL_RESULT_CHARS
      ? `${text.slice(0, MAX_TOOL_RESULT_CHARS)}… [truncated: narrow the query or lower the limit]`
      : text;
  } catch (err) {
    if (err instanceof AiError) throw err;
    const msg = err instanceof Error ? err.message : String(err);
    // zod errors and data errors go back to the model so it can correct the call.
    return JSON.stringify({ error: msg.slice(0, 500) });
  }
}

/**
 * Keeps only citations and item ids the tools actually returned in this turn.
 * [kb:...] markers become numbered references [1], [2]…; [item:...] markers are removed
 * (the UI lists the items). Unverified markers are dropped.
 */
export function ground(
  text: string,
  seenItems: Set<string>,
  seenKb: Map<string, KbHit>,
): Pick<AssistantAnswer, "answer" | "citations" | "item_ids" | "focus_id"> {
  const citations: Citation[] = [];
  const numberOf = new Map<string, number>();
  const itemIds: string[] = [];

  const cite = (kind: string, ref: string): string => {
    if (kind === "item") {
      if (seenItems.has(ref) && !itemIds.includes(ref)) itemIds.push(ref);
      return "";
    }
    const hit = seenKb.get(`kb:${ref}`);
    if (!hit) return "";
    let n = numberOf.get(hit.handle);
    if (!n) {
      n = citations.length + 1;
      numberOf.set(hit.handle, n);
      citations.push({
        n,
        id: ref,
        doc_id: hit.doc_id,
        doc_title: hit.doc_title,
        section: hit.section,
        source: hit.source,
      });
    }
    return `[${n}]`;
  };

  // Accepts single markers and lists in one bracket: [kb:a], [kb:a, kb:b], [item:x; item:y].
  let answer = text.replace(/\s?\[((?:kb|item):[^\]]+)\]/g, (_m, body: string) => {
    const refs = body
      .split(/[,;]\s*/)
      .map((part) => /^(kb|item):(\S+)$/.exec(part.trim()))
      .filter((m): m is RegExpExecArray => !!m);
    const nums = [...new Set(refs.map((m) => cite(m[1]!, m[2]!)).filter(Boolean))];
    return nums.length ? ` ${nums.join("")}` : "";
  });
  answer = answer
    .replace(/(\[\d+\])(?:\s*\1)+/g, "$1")
    .replace(/[ \t]+\n/g, "\n")
    .trim();

  const item_ids = itemIds.slice(0, MAX_ITEMS_RETURNED);
  return { answer, citations, item_ids, focus_id: item_ids.length === 1 ? item_ids[0]! : null };
}
