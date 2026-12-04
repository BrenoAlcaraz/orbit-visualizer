// Runs the assistant test set (evals/assistant-golden.jsonl) and scores each case.
// DEVELOPMENT ONLY: reads with the service role against the LOCAL Supabase (synthetic data).
// Usage (from orbit-product-service-navigator/):
//   bun scripts/run_assistant_evals.ts                    full run (model + tools)
//   bun scripts/run_assistant_evals.ts --retrieval-only   only the knowledge search (cheap; calibrates the cut-off)
//   bun scripts/run_assistant_evals.ts --only cat-05,tmf-01 --delay 4000
// Results are written to evals/results/<timestamp>.json.

import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { SupabaseClient } from "@supabase/supabase-js";
import { AiError, getProvider } from "../src/lib/ai/index.server";
import {
  runAssistant,
  type AssistantAnswer,
  type HistoryTurn,
} from "../src/lib/assistant/engine.server";
import { MIN_KB_SIMILARITY } from "../src/lib/assistant/knowledge-tools.server";
import { PROMPT_VERSION } from "../src/lib/assistant/prompts";

type Expect = {
  numbers?: number[];
  items_all?: string[];
  items_any?: string[];
  docs_any?: string[];
  contains?: string[];
  contains_any?: string[];
  must_not?: string[];
  must_not_regex?: string[];
  refuse?: boolean;
};
type Case = {
  id: string;
  category: string;
  lang: "pt" | "en";
  question: string;
  history?: HistoryTurn[];
  expect: Expect;
};
type Result = {
  id: string;
  category: string;
  pass: boolean;
  failures: string[];
  seconds: number;
  answer?: string;
  citations?: string[];
  item_ids?: string[];
  tools?: string[];
  model_calls?: number;
  tokens?: { input: number; output: number };
};

const ROOT = join(import.meta.dir, "..");

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

async function loadCases(): Promise<Case[]> {
  const raw = await readFile(join(ROOT, "evals", "assistant-golden.jsonl"), "utf8");
  const cases = raw
    .split(/\r?\n/)
    .filter((l) => l.trim())
    .map((l) => JSON.parse(l) as Case);
  const only = arg("--only")?.split(",");
  return only ? cases.filter((c) => only.includes(c.id)) : cases;
}

function looksLike(lang: "pt" | "en", text: string): boolean {
  const pt = (text.match(/\b(não|é|são|que|para|com|uma|os|as|do|da|está|existem)\b/gi) ?? [])
    .length;
  const en = (text.match(/\b(the|is|are|and|of|to|there|which|with|this)\b/gi) ?? []).length;
  return lang === "pt" ? pt >= en : en >= pt;
}

function score(c: Case, r: AssistantAnswer): string[] {
  const e = c.expect;
  const text = r.answer;
  const lower = text.toLowerCase();
  const f: string[] = [];
  for (const n of e.numbers ?? []) {
    if (!new RegExp(`(^|[^\\d.,])${n}([^\\d]|$)`).test(text)) f.push(`number ${n} missing`);
  }
  for (const id of e.items_all ?? []) if (!r.item_ids.includes(id)) f.push(`item ${id} missing`);
  if (e.items_any && !e.items_any.some((id) => r.item_ids.includes(id)))
    f.push("none of items_any");
  if (e.docs_any && !r.citations.some((x) => e.docs_any!.includes(x.doc_id))) {
    f.push(
      `no citation from ${e.docs_any.join("|")} (got ${r.citations.map((x) => x.doc_id).join(",") || "none"})`,
    );
  }
  for (const s of e.contains ?? []) if (!lower.includes(s.toLowerCase())) f.push(`missing "${s}"`);
  if (e.contains_any && !e.contains_any.some((s) => lower.includes(s.toLowerCase()))) {
    f.push(`missing any of ${e.contains_any.join("|")}`);
  }
  for (const s of e.must_not ?? [])
    if (lower.includes(s.toLowerCase())) f.push(`contains forbidden "${s}"`);
  for (const re of e.must_not_regex ?? [])
    if (new RegExp(re, "i").test(text)) f.push(`matches forbidden /${re}/`);
  if (e.refuse && (r.citations.length || r.item_ids.length))
    f.push("expected a refusal, got sources or items");
  if (!looksLike(c.lang, text)) f.push(`answer not in ${c.lang}`);
  return f;
}

async function db(): Promise<SupabaseClient> {
  const url = process.env["SUPABASE_URL"] ?? "";
  if (!/^http:\/\/(127\.0\.0\.1|localhost)[:/]/.test(url)) {
    throw new Error("evals only run against the local Supabase (SUPABASE_URL must be localhost)");
  }
  const { supabaseAdmin } = await import("../src/integrations/supabase/client.server");
  return supabaseAdmin as unknown as SupabaseClient;
}

async function retrievalOnly(cases: Case[]): Promise<void> {
  const provider = getProvider();
  const client = await db();
  const relevant: number[] = [];
  const offTopic: number[] = [];
  console.log("id        top-sim  expected-in-top3  top3");
  for (const c of cases.filter((x) => x.expect.docs_any || x.category === "refuse")) {
    const [v] = await provider.embed([c.question]);
    const { data, error } = await client.rpc("match_kb_chunks", {
      query_embedding: JSON.stringify(v),
      query_text: c.question,
      match_count: 3,
      source_filter: null,
    });
    if (error) throw new Error(error.message);
    const rows = (data ?? []) as { doc_id: string; similarity: number }[];
    const top = Math.max(...rows.map((r) => r.similarity), 0);
    const hit = c.expect.docs_any ? rows.some((r) => c.expect.docs_any!.includes(r.doc_id)) : null;
    if (c.category === "refuse") offTopic.push(top);
    else if (hit) relevant.push(top);
    console.log(
      `${c.id.padEnd(9)} ${top.toFixed(3)}    ${hit === null ? "-" : hit ? "yes" : "NO "}               ${rows.map((r) => r.doc_id).join(", ")}`,
    );
  }
  const minRel = Math.min(...relevant);
  const maxOff = Math.max(...offTopic);
  console.log(
    `\nrelevant top-sim min ${minRel.toFixed(3)} · off-topic top-sim max ${maxOff.toFixed(3)} · current cut-off ${MIN_KB_SIMILARITY}`,
  );
  console.log(
    minRel > maxOff
      ? `a cut-off between ${maxOff.toFixed(2)} and ${minRel.toFixed(2)} separates them`
      : "relevant and off-topic overlap: the cut-off alone cannot separate them (the prompt must refuse)",
  );
  console.log(
    "note: questions are searched as typed; the assistant usually translates to English first",
  );
}

async function full(cases: Case[]): Promise<void> {
  const provider = getProvider();
  const client = await db();
  const delay = Number(arg("--delay") ?? "2000");
  const results: Result[] = [];

  for (const [i, c] of cases.entries()) {
    if (i > 0 && delay > 0) await new Promise((r) => setTimeout(r, delay));
    const started = Date.now();
    try {
      const r = await runAssistant(
        { question: c.question, history: c.history ?? [] },
        { provider, db: client as never, userKey: "evals" },
      );
      const failures = score(c, r);
      results.push({
        id: c.id,
        category: c.category,
        pass: failures.length === 0,
        failures,
        seconds: (Date.now() - started) / 1000,
        answer: r.answer,
        citations: r.citations.map((x) => `${x.doc_id}#${x.section}`),
        item_ids: r.item_ids,
        tools: r.meta.tools,
        model_calls: r.meta.model_calls,
        tokens: { input: r.meta.input_tokens, output: r.meta.output_tokens },
      });
    } catch (err) {
      const msg = err instanceof AiError ? `[${err.code}] ${err.message}` : String(err);
      results.push({
        id: c.id,
        category: c.category,
        pass: false,
        failures: [`error ${msg}`],
        seconds: (Date.now() - started) / 1000,
      });
    }
    const last = results[results.length - 1]!;
    console.log(
      `${last.pass ? "PASS" : "FAIL"}  ${c.id.padEnd(8)} ${last.seconds.toFixed(1).padStart(5)}s  ${last.failures.join("; ")}`,
    );
  }

  const byCat = new Map<string, { pass: number; total: number }>();
  for (const r of results) {
    const s = byCat.get(r.category) ?? { pass: 0, total: 0 };
    s.total++;
    if (r.pass) s.pass++;
    byCat.set(r.category, s);
  }
  const passed = results.filter((r) => r.pass).length;
  const tokens = results.reduce((a, r) => a + (r.tokens?.input ?? 0) + (r.tokens?.output ?? 0), 0);
  const avgSec = results.reduce((a, r) => a + r.seconds, 0) / Math.max(results.length, 1);
  console.log(
    `\n${passed}/${results.length} passed · avg ${avgSec.toFixed(1)}s · ${tokens} tokens`,
  );
  for (const [cat, s] of byCat) console.log(`  ${cat.padEnd(10)} ${s.pass}/${s.total}`);

  const dir = join(ROOT, "evals", "results");
  await mkdir(dir, { recursive: true });
  const file = join(dir, `${new Date().toISOString().replace(/[:.]/g, "-")}.json`);
  await writeFile(
    file,
    JSON.stringify(
      {
        provider: provider.name,
        embedding_model: provider.embeddingModelId,
        prompt_version: PROMPT_VERSION,
        kb_cut_off: MIN_KB_SIMILARITY,
        passed,
        total: results.length,
        results,
      },
      null,
      2,
    ),
  );
  console.log(`report: ${file}`);
}

async function main(): Promise<void> {
  const cases = await loadCases();
  if (process.argv.includes("--retrieval-only")) await retrievalOnly(cases);
  else await full(cases);
}

main().catch((err: unknown) => {
  console.error("FAILED", err instanceof Error ? err.message : err);
  process.exit(1);
});
