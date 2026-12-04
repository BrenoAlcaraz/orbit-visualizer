import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Bot, Loader2, RotateCcw, Send } from "lucide-react";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { askKnowledgeAssistant, type AssistantResponse } from "@/lib/assistant/chat.functions";
import type { Item } from "@/lib/catalog";
import { StatusDot } from "./StatusBadge";
import { AssistantText } from "./AssistantText";

type Citation = Extract<AssistantResponse, { answer: string }>["citations"][number];
type Msg =
  | { role: "user"; text: string }
  | { role: "bot"; text: string; ids: string[]; citations: Citation[]; failed?: boolean };

const HISTORY_TURNS = 8;
const SUGGESTIONS: { group: string; questions: string[] }[] = [
  {
    group: "Catalog",
    questions: ["Which services are unvalidated?", "Which items lack an owner?"],
  },
  {
    group: "Using the app",
    questions: ["How do I request a change to an item?", "What do the maturity statuses mean?"],
  },
  {
    group: "TM Forum",
    questions: [
      "What is the difference between CFS and RFS?",
      "Which TM Forum APIs manage catalogs?",
    ],
  },
];

export function Assistant({
  open,
  onOpenChange,
  byId,
  selectedItemId,
  onFocus,
  onOpen,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  byId: Map<string, Item>;
  selectedItemId: string | null;
  onFocus: (id: string) => void;
  onOpen: (id: string) => void;
}) {
  const ask = useServerFn(askKnowledgeAssistant);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // Block body on purpose: newer browsers return a Promise from scrollIntoView, and an effect must return nothing.
    endRef.current?.scrollIntoView({ block: "end" });
  }, [msgs, busy]);

  const send = async (text: string) => {
    const question = text.trim();
    if (!question || busy) return;
    const history = msgs
      .filter((m) => !(m.role === "bot" && m.failed))
      .slice(-HISTORY_TURNS)
      .map((m) => ({
        role: m.role === "user" ? ("user" as const) : ("assistant" as const),
        text: m.text.slice(0, 2000),
      }));
    setMsgs((m) => [...m, { role: "user", text: question }]);
    setQ("");
    setBusy(true);
    const fail = (t: string) =>
      setMsgs((m) => [...m, { role: "bot", text: t, ids: [], citations: [], failed: true }]);
    try {
      const r = await ask({
        data: { question, history, ...(selectedItemId ? { selectedItemId } : {}) },
      });
      if ("error" in r) fail(r.error);
      else {
        setMsgs((m) => [
          ...m,
          {
            role: "bot",
            text: r.answer,
            ids: r.item_ids.filter((id) => byId.has(id)),
            citations: r.citations,
          },
        ]);
        if (r.focus_id && byId.has(r.focus_id)) onFocus(r.focus_id);
      }
    } catch (err) {
      fail(
        String((err as Error)?.message ?? "").includes("Unauthorized")
          ? "Your session has expired. Sign in again to use the assistant."
          : "Something went wrong. Please try again.",
      );
    }
    setBusy(false);
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="flex w-full flex-col sm:max-w-md">
        <SheetHeader>
          <SheetTitle className="flex items-center gap-2">
            <Bot className="size-5 text-primary" /> PSR assistant
          </SheetTitle>
          <SheetDescription>
            Ask about the catalog, how the app works, or the TM Forum P-S-R model. Answers come only
            from the live catalog and the knowledge base.
          </SheetDescription>
        </SheetHeader>

        <div className="flex-1 space-y-4 overflow-y-auto px-4" aria-live="polite">
          {msgs.length === 0 && (
            <div className="space-y-4">
              {SUGGESTIONS.map((g) => (
                <section key={g.group} className="space-y-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    {g.group}
                  </h3>
                  {g.questions.map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => send(s)}
                      className="block w-full rounded-lg border px-3 py-2 text-left text-sm hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      {s}
                    </button>
                  ))}
                </section>
              ))}
            </div>
          )}

          {msgs.map((m, i) =>
            m.role === "user" ? (
              <div
                key={i}
                className="ml-8 whitespace-pre-wrap rounded-lg bg-primary px-3 py-2 text-sm text-primary-foreground"
              >
                {m.text}
              </div>
            ) : (
              <div
                key={i}
                className={`mr-4 space-y-3 rounded-lg px-3 py-2 text-sm ${m.failed ? "border border-destructive/40 bg-destructive/5" : "bg-muted"}`}
              >
                <AssistantText text={m.text} />

                {m.citations.length > 0 && (
                  <div className="space-y-1 border-t pt-2">
                    <p className="text-xs font-semibold text-muted-foreground">Sources</p>
                    <ol className="space-y-0.5 text-xs text-muted-foreground">
                      {m.citations.map((c) => (
                        <li key={c.id}>
                          <span className="font-semibold text-primary">[{c.n}]</span> {c.doc_title}{" "}
                          › {c.section}
                          <span className="ml-1 rounded bg-card px-1">
                            {c.source === "tmf" ? "TM Forum" : "PSR Visualizer"}
                          </span>
                        </li>
                      ))}
                    </ol>
                  </div>
                )}

                {m.ids.length > 0 && (
                  <div className="space-y-1 border-t pt-2">
                    {m.ids.slice(0, 25).map((id) => {
                      const it = byId.get(id)!;
                      return (
                        <button
                          key={id}
                          type="button"
                          onClick={() => onOpen(id)}
                          className="flex w-full items-center gap-2 rounded bg-card px-2 py-1.5 text-left text-xs hover:ring-1 hover:ring-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          <StatusDot status={it.status} />
                          <span className="truncate">{it.name}</span>
                          <span className="ml-auto text-muted-foreground">{it.layer}</span>
                        </button>
                      );
                    })}
                    <p className="text-xs text-muted-foreground">
                      From the live catalog · {m.ids.length} linked items
                    </p>
                  </div>
                )}
              </div>
            ),
          )}

          {busy && (
            <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin" /> Looking it up…
            </p>
          )}
          <div ref={endRef} />
        </div>

        <div className="space-y-2 p-4">
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              send(q);
            }}
          >
            <Input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Ask a question…"
              aria-label="Question for the assistant"
              maxLength={1000}
            />
            <Button type="submit" size="icon" disabled={busy} aria-label="Send question">
              <Send className="size-4" />
            </Button>
          </form>
          {msgs.length > 0 && (
            <Button
              type="button"
              variant="link"
              size="sm"
              className="h-auto px-0 text-muted-foreground"
              disabled={busy}
              onClick={() => setMsgs([])}
            >
              <RotateCcw className="size-3.5" /> New conversation
            </Button>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
