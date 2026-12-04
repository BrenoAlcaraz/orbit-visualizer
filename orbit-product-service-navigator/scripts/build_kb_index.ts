// Indexes knowledge/**/*.md into public.kb_chunks (chunk → embed → upsert, remove orphans).
// Usage (from orbit-product-service-navigator/):
//   bun scripts/build_kb_index.ts             incremental: embeds only new or changed chunks
//   bun scripts/build_kb_index.ts --dry-run   shows the chunks, calls nothing
//   bun scripts/build_kb_index.ts --force     re-embeds everything
// Needs SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY and the AI_PROVIDER variables (.env.local).
// Switching embedding model (e.g. Gemini → Foundry) re-embeds everything automatically.

import { readdir, readFile } from "node:fs/promises";
import { join, relative } from "node:path";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getProvider } from "../src/lib/ai/index.server";
import { chunkKbDoc, parseKbDoc, sha256Hex, type KbChunk } from "../src/lib/assistant/kb-chunker";

const ROOT = join(import.meta.dir, "..", "knowledge");
const UPSERT_BATCH = 50;

async function listMarkdown(dir: string): Promise<string[]> {
  const out: string[] = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...(await listMarkdown(full)));
    else if (entry.name.endsWith(".md") && entry.name.toLowerCase() !== "readme.md") out.push(full);
  }
  return out.sort();
}

async function loadChunks(): Promise<KbChunk[]> {
  const chunks: KbChunk[] = [];
  const docIds = new Set<string>();
  for (const file of await listMarkdown(ROOT)) {
    const rel = relative(ROOT, file).replaceAll("\\", "/");
    const doc = parseKbDoc(await readFile(file, "utf8"), rel);
    if (docIds.has(doc.id)) throw new Error(`${rel}: duplicate id "${doc.id}"`);
    docIds.add(doc.id);
    chunks.push(...chunkKbDoc(doc));
  }
  return chunks;
}

async function main(): Promise<void> {
  const dryRun = process.argv.includes("--dry-run");
  const force = process.argv.includes("--force");

  const chunks = await loadChunks();
  const longest = Math.max(...chunks.map((c) => c.content.length));
  console.log(
    `${chunks.length} chunks from ${new Set(chunks.map((c) => c.docId)).size} docs · longest ${longest} chars`,
  );

  if (dryRun) {
    for (const c of chunks) console.log(`  ${c.id.padEnd(60)} ${c.content.length} chars`);
    return;
  }

  const provider = getProvider();
  const { supabaseAdmin } = await import("../src/integrations/supabase/client.server");
  // kb_chunks is not in the generated Database types yet.
  const db = supabaseAdmin as unknown as SupabaseClient;

  const { data: existing, error: readErr } = await db
    .from("kb_chunks")
    .select("id, content_hash")
    .order("id")
    .range(0, 9999);
  if (readErr) throw new Error(`reading kb_chunks: ${readErr.message}`);
  const existingHash = new Map(
    (existing ?? []).map((r) => [r.id as string, r.content_hash as string]),
  );

  const hashed = await Promise.all(
    chunks.map(async (c) => ({
      c,
      hash: await sha256Hex(`${provider.embeddingModelId}\n${c.content}`),
    })),
  );
  const todo = hashed.filter(({ c, hash }) => force || existingHash.get(c.id) !== hash);
  console.log(
    `provider ${provider.embeddingModelId} · ${todo.length} to embed · ${chunks.length - todo.length} unchanged`,
  );

  for (let i = 0; i < todo.length; i += UPSERT_BATCH) {
    const batch = todo.slice(i, i + UPSERT_BATCH);
    const vectors = await provider.embed(batch.map(({ c }) => c.content));
    const rows = batch.map(({ c, hash }, j) => ({
      id: c.id,
      doc_id: c.docId,
      doc_title: c.docTitle,
      section: c.section,
      source: c.source,
      doc_version: c.docVersion,
      content: c.content,
      content_hash: hash,
      embedding_model: provider.embeddingModelId,
      embedding: JSON.stringify(vectors[j]),
      updated_at: new Date().toISOString(),
    }));
    const { error } = await db.from("kb_chunks").upsert(rows, { onConflict: "id" });
    if (error) throw new Error(`upserting kb_chunks: ${error.message}`);
    console.log(`  upserted ${Math.min(i + UPSERT_BATCH, todo.length)}/${todo.length}`);
  }

  const current = new Set(chunks.map((c) => c.id));
  const orphans = [...existingHash.keys()].filter((id) => !current.has(id));
  if (orphans.length) {
    const { error } = await db.from("kb_chunks").delete().in("id", orphans);
    if (error) throw new Error(`deleting orphans: ${error.message}`);
  }
  console.log(`done · ${orphans.length} removed`);
}

main().catch((err: unknown) => {
  console.error("FAILED", err instanceof Error ? err.message : err);
  process.exit(1);
});
