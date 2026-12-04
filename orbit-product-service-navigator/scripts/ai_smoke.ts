// Smoke test for the AI provider layer. Sends only fixed, made-up text (no catalog data).
// Usage (from orbit-product-service-navigator/): bun scripts/ai_smoke.ts
// Bun loads .env / .env.local automatically; set AI_PROVIDER and that provider's variables there.

import { AiError, getProvider, type ChatMessage } from "../src/lib/ai/index.server";

async function main(): Promise<void> {
  const provider = getProvider();
  console.log(`provider: ${provider.name}`);

  // 1. Plain chat.
  const hello = await provider.chat({
    messages: [{ role: "user", content: "Reply with exactly: pong" }],
    maxOutputTokens: 512,
  });
  console.log(`1. chat ok · model=${hello.model} · answer=${JSON.stringify(hello.content)}`);

  // 2. Tool calling round trip.
  const tools = [
    {
      name: "get_status",
      description: "Returns the maturity status of a catalog item by id.",
      parameters: {
        type: "object",
        properties: { id: { type: "string" } },
        required: ["id"],
        additionalProperties: false,
      },
    },
  ];
  const messages: ChatMessage[] = [
    { role: "user", content: "What is the status of item rfs-001? Use the tool." },
  ];
  const first = await provider.chat({ messages, tools, maxOutputTokens: 1024 });
  const call = first.toolCalls[0];
  if (!call) throw new Error("2. expected a tool call, got none");
  console.log(`2. tool call ok · ${call.name}(${call.arguments})`);
  messages.push({ role: "assistant", content: first.content, toolCalls: first.toolCalls });
  messages.push({
    role: "tool",
    toolCallId: call.id,
    content: JSON.stringify({ status: "reviewed" }),
  });
  const second = await provider.chat({ messages, tools, maxOutputTokens: 1024 });
  console.log(`   follow-up answer=${JSON.stringify(second.content)}`);

  // 3. Structured output.
  const structured = await provider.chat({
    messages: [{ role: "user", content: "Name one TM Forum layer and say if it faces customers." }],
    responseSchema: {
      name: "layer_answer",
      schema: {
        type: "object",
        properties: { layer: { type: "string" }, customer_facing: { type: "boolean" } },
        required: ["layer", "customer_facing"],
        additionalProperties: false,
      },
    },
    maxOutputTokens: 1024,
  });
  console.log(`3. structured ok · ${JSON.stringify(JSON.parse(structured.content ?? "null"))}`);

  // 4. Embeddings.
  const [a, b, c] = await provider.embed([
    "Customer-facing service",
    "Serviço voltado ao cliente",
    "Fiber optic cable",
  ]);
  if (!a || !b || !c) throw new Error("4. missing embeddings");
  const cos = (x: number[], y: number[]) => x.reduce((s, v, i) => s + v * (y[i] ?? 0), 0);
  console.log(
    `4. embed ok · dims=${a.length} · sim(EN,PT)=${cos(a, b).toFixed(3)} · sim(EN,cable)=${cos(a, c).toFixed(3)}`,
  );
}

main().catch((err: unknown) => {
  if (err instanceof AiError) console.error(`FAILED [${err.code}] ${err.message}`);
  else console.error("FAILED", err);
  process.exit(1);
});
