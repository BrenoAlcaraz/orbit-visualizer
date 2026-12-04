// Asks the assistant engine from the terminal. DEVELOPMENT ONLY: reads with the service role
// (no RLS), so use it only against the local Supabase with synthetic data.
// Usage (from orbit-product-service-navigator/):
//   bun scripts/ask.ts "what depends on RFS 001?"
//   bun scripts/ask.ts "o que é um CFS?" --verbose

import { getProvider, AiError } from "../src/lib/ai/index.server";
import { runAssistant } from "../src/lib/assistant/engine.server";

async function main(): Promise<void> {
  const verbose = process.argv.includes("--verbose");
  const question = process.argv
    .slice(2)
    .filter((a) => a !== "--verbose")
    .join(" ")
    .trim();
  if (!question) throw new Error('usage: bun scripts/ask.ts "question" [--verbose]');

  const url = process.env["SUPABASE_URL"] ?? "";
  if (!/^http:\/\/(127\.0\.0\.1|localhost)[:/]/.test(url)) {
    throw new Error(
      "scripts/ask.ts only runs against the local Supabase (SUPABASE_URL must be localhost)",
    );
  }
  const { supabaseAdmin } = await import("../src/integrations/supabase/client.server");

  const started = Date.now();
  const r = await runAssistant(
    { question, history: [] },
    { provider: getProvider(), db: supabaseAdmin, userKey: "cli" },
  );
  console.log(`\n${r.answer}\n`);
  if (r.citations.length) {
    console.log("Sources:");
    for (const c of r.citations) console.log(`  [${c.n}] ${c.doc_title} > ${c.section}`);
  }
  if (r.item_ids.length)
    console.log(`Items: ${r.item_ids.join(", ")}${r.focus_id ? `  (focus ${r.focus_id})` : ""}`);
  console.log(
    `\n${((Date.now() - started) / 1000).toFixed(1)}s · ${r.meta.model_calls} model calls · tools: ${r.meta.tools.join(", ") || "none"}` +
      (verbose
        ? ` · tokens in/out ${r.meta.input_tokens}/${r.meta.output_tokens} · prompt ${r.meta.prompt_version}`
        : ""),
  );
}

main().catch((err: unknown) => {
  if (err instanceof AiError) console.error(`FAILED [${err.code}] ${err.message}`);
  else console.error("FAILED", err instanceof Error ? err.message : err);
  process.exit(1);
});
