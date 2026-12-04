// Knowledge-base search tool (knowledge/**/*.md indexed in kb_chunks). Reads with the caller's client (RLS).

import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { ChatProvider, ToolDef } from "@/lib/ai/provider";

/** Chunks below this cosine similarity are dropped. Calibrated on evals (relevant top ≥ 0.61, off-topic top ≤ 0.48). */
export const MIN_KB_SIMILARITY = 0.55;

export type KbHit = {
  handle: string;
  doc_id: string;
  doc_title: string;
  section: string;
  source: string;
  content: string;
  similarity: number;
};

const args = z.object({
  query: z.string().min(2).max(500),
  source: z.enum(["system", "tmf"]).optional(),
});

export const SEARCH_KNOWLEDGE_DEF: ToolDef = {
  name: "search_knowledge",
  description:
    'Search the knowledge base: how the PSR Visualizer app works (source "system") and the TM Forum P-S-R model, SID, CFS/RFS, ODA, eTOM, Open APIs (source "tmf"). Write the query in English. Returns passages with a citation handle.',
  parameters: {
    type: "object",
    properties: {
      query: { type: "string", description: "Search text, in English" },
      source: { type: "string", enum: ["system", "tmf"] },
    },
    required: ["query"],
    additionalProperties: false,
  },
};

export async function searchKnowledge(
  raw: unknown,
  deps: { db: SupabaseClient; provider: ChatProvider; signal?: AbortSignal | undefined },
): Promise<{ results: KbHit[] } | { results: []; note: string }> {
  const a = args.parse(raw);
  const [vector] = await deps.provider.embed([a.query], deps.signal);
  const { data, error } = await deps.db.rpc("match_kb_chunks", {
    query_embedding: JSON.stringify(vector),
    query_text: a.query,
    match_count: 5,
    source_filter: a.source ?? null,
  });
  if (error) throw new Error(`knowledge search failed: ${error.message}`);
  const rows = (data ?? []) as (Omit<KbHit, "handle"> & { id: string })[];
  const results: KbHit[] = rows
    .filter((r) => r.similarity >= MIN_KB_SIMILARITY)
    .map(({ id, ...r }) => ({
      handle: `kb:${id}`,
      ...r,
      similarity: Number(r.similarity.toFixed(3)),
    }));
  if (!results.length) return { results: [], note: "No relevant passage in the knowledge base." };
  return { results };
}
