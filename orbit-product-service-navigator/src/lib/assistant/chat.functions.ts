// Server function behind the assistant panel. Requires a signed-in user; reads use that user's RLS.
// The client sends only the question, a short history and the selected item (decision D-16).

import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const input = z.object({
  question: z.string().trim().min(1).max(1000),
  history: z
    .array(z.object({ role: z.enum(["user", "assistant"]), text: z.string().max(2000) }))
    .max(8)
    .default([]),
  selectedItemId: z.string().max(200).optional(),
});

export type AssistantResponse =
  | {
      answer: string;
      citations: { n: number; id: string; doc_title: string; section: string; source: string }[];
      item_ids: string[];
      focus_id: string | null;
    }
  | { error: string };

const MESSAGES = {
  not_configured: "The assistant is not configured.",
  rate_limited: "Too many requests right now — please try again shortly.",
  content_filtered: "This question or answer was blocked by the content policy.",
  timeout: "The assistant took too long to answer. Please try again.",
  default: "The assistant could not answer right now.",
} as const;

export const askKnowledgeAssistant = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: unknown) => input.parse(d))
  .handler(async ({ data, context }): Promise<AssistantResponse> => {
    // Server-only modules are loaded inside the handler so they never reach the client bundle.
    const [{ getProvider, AiError }, { runAssistant }] = await Promise.all([
      import("@/lib/ai/index.server"),
      import("./engine.server"),
    ]);
    const started = Date.now();
    try {
      const result = await runAssistant(
        { question: data.question, history: data.history, selectedItemId: data.selectedItemId },
        {
          provider: getProvider(),
          db: context.supabase,
          userKey: context.userId,
          signal: AbortSignal.timeout(90_000),
        },
      );
      // Metrics only: no question or answer text (pending S-05).
      console.info(
        JSON.stringify({
          event: "assistant.answer",
          ms: Date.now() - started,
          ...result.meta,
          items: result.item_ids.length,
          citations: result.citations.length,
        }),
      );
      const { meta: _meta, ...answer } = result;
      return {
        ...answer,
        citations: answer.citations.map(({ n, id, doc_title, section, source }) => ({
          n,
          id,
          doc_title,
          section,
          source,
        })),
      };
    } catch (err) {
      const code = err instanceof AiError ? err.code : "unexpected";
      console.error(
        JSON.stringify({
          event: "assistant.error",
          ms: Date.now() - started,
          code,
          message: String((err as Error)?.message ?? err).slice(0, 300),
        }),
      );
      return {
        error: code in MESSAGES ? MESSAGES[code as keyof typeof MESSAGES] : MESSAGES.default,
      };
    }
  });
