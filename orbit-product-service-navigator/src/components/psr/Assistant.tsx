import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Bot, Loader2, Send } from "lucide-react";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { askAssistant } from "@/lib/assistant.functions";
import type { Evidence, Item, Relation } from "@/lib/catalog";
import { StatusDot } from "./StatusBadge";

type Msg = { role: "user" | "bot"; text: string; ids?: string[] };
const SUGGESTIONS = [
  "Show unvalidated services",
  "What depends on Betzdorf teleport gateway?",
  "Which items lack an owner?",
  "What is O3b mPOWER Enterprise made of?",
];

export function Assistant({ open, onOpenChange, items, relations, evidence, byId, onFocus, onOpen }: {
  open: boolean; onOpenChange: (o: boolean) => void; items: Item[]; relations: Relation[]; evidence: Evidence[];
  byId: Map<string, Item>; onFocus: (id: string) => void; onOpen: (id: string) => void;
}) {
  const ask = useServerFn(askAssistant);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);

  const send = async (text: string) => {
    if (!text.trim() || busy) return;
    setMsgs((m) => [...m, { role: "user", text }]);
    setQ("");
    setBusy(true);
    const ev = new Set(evidence.map((e) => e.item_id));
    const catalog = JSON.stringify({
      items: items.map((i) => ({ id: i.id, n: i.name, l: i.layer, k: i.kind, d: i.domain, s: i.status, o: i.owner, a: i.aliases, ev: ev.has(i.id) })),
      edges: relations.map((r) => [r.parent_id, r.child_id]),
    });
    try {
      const r = await ask({ data: { question: text, catalog } });
      if ("error" in r && r.error) setMsgs((m) => [...m, { role: "bot", text: r.error! }]);
      else if ("answer" in r) {
        setMsgs((m) => [...m, { role: "bot", text: r.answer, ids: r.item_ids.filter((id: string) => byId.has(id)) }]);
        if (r.focus_id && byId.has(r.focus_id)) onFocus(r.focus_id);
      }
    } catch {
      setMsgs((m) => [...m, { role: "bot", text: "Something went wrong. Please try again." }]);
    }
    setBusy(false);
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="flex w-full flex-col sm:max-w-md">
        <SheetHeader>
          <SheetTitle className="flex items-center gap-2"><Bot className="size-5 text-primary" /> Catalog assistant</SheetTitle>
          <SheetDescription>Finds, explains and proposes. Owners still validate and implement.</SheetDescription>
        </SheetHeader>
        <div className="flex-1 space-y-3 overflow-y-auto px-4">
          {msgs.length === 0 && (
            <div className="space-y-2">
              {SUGGESTIONS.map((s) => (
                <button key={s} onClick={() => send(s)} className="block w-full rounded-lg border px-3 py-2 text-left text-sm hover:bg-muted">{s}</button>
              ))}
            </div>
          )}
          {msgs.map((m, i) => (
            <div key={i} className={m.role === "user" ? "ml-8 rounded-lg bg-primary px-3 py-2 text-sm text-primary-foreground" : "mr-4 space-y-2 rounded-lg bg-muted px-3 py-2 text-sm"}>
              <p className="whitespace-pre-wrap">{m.text}</p>
              {m.ids && m.ids.length > 0 && (
                <div className="space-y-1">
                  {m.ids.slice(0, 25).map((id) => {
                    const it = byId.get(id)!;
                    return (
                      <button key={id} onClick={() => onOpen(id)} className="flex w-full items-center gap-2 rounded bg-card px-2 py-1 text-left text-xs hover:ring-1 hover:ring-primary">
                        <StatusDot status={it.status} /><span className="truncate">{it.name}</span>
                        <span className="ml-auto text-muted-foreground">{it.layer}</span>
                      </button>
                    );
                  })}
                  <p className="text-[10px] text-muted-foreground">Source: live catalog · {m.ids.length} linked items</p>
                </div>
              )}
            </div>
          ))}
          {busy && <Loader2 className="size-4 animate-spin text-muted-foreground" />}
        </div>
        <form className="flex gap-2 p-4" onSubmit={(e) => { e.preventDefault(); send(q); }}>
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ask in business language…" />
          <Button type="submit" size="icon" disabled={busy} aria-label="Send"><Send className="size-4" /></Button>
        </form>
      </SheetContent>
    </Sheet>
  );
}
