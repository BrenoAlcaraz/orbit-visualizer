import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const SYSTEM = `You are the P-S-R catalog assistant. You navigate a TM Forum Product-Service-Resource catalog for a telecommunications operator.
Relations are parent>child: products depend on services, CFS depend on RFS, services depend on resources. "What depends on X" = all ancestors of X (transitively). "What is X made of" = all descendants.
Statuses in order: simulated, reviewed, validated, implemented, operational. "Unvalidated" = simulated or reviewed.
Answer ONLY from the catalog provided. Respond with JSON: {"answer": string (concise, business language, max 90 words), "item_ids": string[] (the matching item ids), "focus_id": string|null (single item to select if the question is about one item)}.`;

export const askAssistant = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) =>
    z.object({ question: z.string().min(1).max(500), catalog: z.string().max(100000) }).parse(d),
  )
  .handler(async ({ data }) => {
    const key = process.env["LOVABLE_API_KEY"];
    if (!key) return { error: "The assistant is not configured." };
    const res = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "google/gemini-3-flash-preview",
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: SYSTEM },
          { role: "user", content: `CATALOG:\n${data.catalog}\n\nQUESTION: ${data.question}` },
        ],
      }),
    });
    if (res.status === 429) return { error: "Too many requests right now — please try again shortly." };
    if (res.status === 402) return { error: "AI credits are exhausted for this workspace." };
    if (!res.ok) return { error: "The assistant could not answer right now." };
    const json = await res.json();
    try {
      const parsed = JSON.parse(json.choices?.[0]?.message?.content ?? "{}");
      return {
        answer: String(parsed.answer ?? ""),
        item_ids: Array.isArray(parsed.item_ids) ? parsed.item_ids.map(String) : [],
        focus_id: parsed.focus_id ? String(parsed.focus_id) : null,
      };
    } catch {
      return { error: "The assistant returned an unreadable answer." };
    }
  });
