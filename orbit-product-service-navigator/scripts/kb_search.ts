// Tries a search against the knowledge base, the same way the assistant will.
// Usage (from orbit-product-service-navigator/):
//   bun scripts/kb_search.ts "what is the difference between CFS and RFS?"
//   bun scripts/kb_search.ts "como faço um change request?" --source system

import type { SupabaseClient } from "@supabase/supabase-js";
import { getProvider } from "../src/lib/ai/index.server";

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const sourceAt = args.indexOf("--source");
  const source = sourceAt >= 0 ? (args[sourceAt + 1] ?? null) : null;
  const query = args
    .filter((_, i) => sourceAt < 0 || (i !== sourceAt && i !== sourceAt + 1))
    .join(" ")
    .trim();
  if (!query) throw new Error('usage: bun scripts/kb_search.ts "question" [--source system|tmf]');

  const [vector] = await getProvider().embed([query]);
  const { supabaseAdmin } = await import("../src/integrations/supabase/client.server");
  const db = supabaseAdmin as unknown as SupabaseClient;
  const { data, error } = await db.rpc("match_kb_chunks", {
    query_embedding: JSON.stringify(vector),
    query_text: query,
    match_count: 5,
    source_filter: source,
  });
  if (error) throw new Error(error.message);

  for (const r of (data ?? []) as {
    id: string;
    similarity: number;
    score: number;
    content: string;
  }[]) {
    const preview = r.content.split("\n").slice(2).join(" ").slice(0, 110);
    console.log(`${r.similarity.toFixed(3)}  ${r.score.toFixed(4)}  ${r.id}\n        ${preview}…`);
  }
}

main().catch((err: unknown) => {
  console.error("FAILED", err instanceof Error ? err.message : err);
  process.exit(1);
});
