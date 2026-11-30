import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { toast } from "sonner";
import { Check, ExternalLink, Hand, Link2, Plus } from "lucide-react";
import type { User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import {
  STATUSES, KIND_LABEL, domainLabel, statusIndex, statusLabel,
  type Attribute, type Evidence, type Graph, type History, type Item, type Status,
} from "@/lib/catalog";
import { StatusBadge, StatusDot } from "./StatusBadge";
import { useRefresh, useRoles } from "@/hooks/use-catalog";
import { RequestChange } from "./RequestChange";

type Props = {
  item: Item | null;
  onClose: () => void;
  user: User | null;
  graph: Graph;
  byId: Map<string, Item>;
  evidence: Evidence[];
  history: History[];
  attributes: Attribute[];
  onNavigate: (id: string) => void;
};

export function ItemSheet({ item, onClose, user, graph, byId, evidence, history, attributes, onNavigate }: Props) {
  const refresh = useRefresh();
  const roles = useRoles(user);
  const reviewer = !!roles.data?.reviewer;
  const [owner, setOwner] = useState("");
  const [nextAction, setNextAction] = useState("");
  const [notes, setNotes] = useState("");
  const [gate, setGate] = useState("");
  const [evLabel, setEvLabel] = useState("");
  const [evUrl, setEvUrl] = useState("");
  const [attrName, setAttrName] = useState("");
  const [attrValue, setAttrValue] = useState("");

  useEffect(() => {
    setOwner(item?.owner ?? "");
    setNextAction(item?.next_action ?? "");
    setNotes(item?.notes ?? "");
    setGate("");
  }, [item?.id, item?.owner, item?.next_action, item?.notes]);

  if (!item) return <Sheet open={false} onOpenChange={onClose}><SheetContent /></Sheet>;

  const actor = user?.email ?? "unknown";
  const guard = () => {
    if (!user) { toast.error("Sign in to update the catalog."); return false; }
    if (!reviewer) { toast.error("Direct edits are for the P-S-R team. Use 'Request a change' below."); return false; }
    return true;
  };
  const run = async (p: PromiseLike<{ error: { message: string } | null }>, ok: string) => {
    const { error } = await p;
    if (error) { toast.error(error.message); return; }
    toast.success(ok);
    refresh();
  };

  const setStatus = async (s: Status) => {
    if (!guard() || s === item.status) return;
    const { error } = await supabase.from("catalog_items").update({ status: s, updated_at: new Date().toISOString() }).eq("id", item.id);
    if (error) { toast.error(error.message); return; }
    await run(
      supabase.from("status_history").insert({ item_id: item.id, from_status: item.status, to_status: s, gate: gate || null, changed_by: actor }),
      `Moved to ${statusLabel(s)}`,
    );
    setGate("");
  };
  const save = () =>
    guard() &&
    run(
      supabase.from("catalog_items").update({ owner: owner || null, next_action: nextAction || null, notes: notes || null, updated_at: new Date().toISOString() }).eq("id", item.id),
      "Saved",
    );
  const claim = () => {
    if (!guard()) return;
    setOwner(actor);
    run(supabase.from("catalog_items").update({ owner: actor }).eq("id", item.id), "You now own this item");
  };
  const addEvidence = async () => {
    if (!guard()) return;
    if (!evLabel || !/^https?:\/\//.test(evUrl)) { toast.error("Add a label and a valid link (https://…)"); return; }
    await run(supabase.from("item_evidence").insert({ item_id: item.id, label: evLabel, url: evUrl, created_by: actor }), "Evidence attached");
    setEvLabel(""); setEvUrl("");
  };
  const addAttr = async () => {
    if (!guard() || !attrName) return;
    await run(supabase.from("item_attributes").insert({ item_id: item.id, name: attrName, value: attrValue || null }), "Attribute added");
    setAttrName(""); setAttrValue("");
  };
  const setAttrStatus = (a: Attribute, s: Status) =>
    guard() && run(supabase.from("item_attributes").update({ status: s }).eq("id", a.id), "Attribute updated");

  const ev = evidence.filter((e) => e.item_id === item.id);
  const hist = history.filter((h) => h.item_id === item.id);
  const attrs = attributes.filter((a) => a.item_id === item.id);
  const parents = (graph.parents.get(item.id) ?? []).map((id) => byId.get(id)!).filter(Boolean);
  const children = (graph.children.get(item.id) ?? []).map((id) => byId.get(id)!).filter(Boolean);
  const idx = statusIndex(item.status);

  return (
    <Sheet open onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-xl">
        <SheetHeader>
          <div className="flex flex-wrap items-center gap-2 text-xs uppercase text-muted-foreground">
            <span className="rounded px-1.5 py-0.5 font-bold text-on-layer" style={{ background: `var(--layer-${item.layer})` }}>{item.layer}</span>
            <span>{KIND_LABEL[item.kind] ?? item.kind}</span>·<span>{domainLabel(item.domain)}</span>
          </div>
          <SheetTitle className="text-xl">{item.name}</SheetTitle>
          <SheetDescription>{item.description}</SheetDescription>
          {item.aliases.length > 0 && (
            <p className="text-xs text-muted-foreground">Also known as: {item.aliases.join(", ")}</p>
          )}
        </SheetHeader>

        <div className="space-y-6 px-4 pb-8">
          {!user && (
            <p className="rounded-lg bg-muted p-3 text-sm">
              <Link to="/auth" className="font-semibold text-primary underline">Sign in</Link> to request changes. Owners' edits are published after P-S-R team review.
            </p>
          )}

          {user && !reviewer && <RequestChange item={item} attributes={attrs} user={user} />}

          <section className="space-y-2">
            <h3 className="text-sm font-semibold">Maturity</h3>
            <div className="grid grid-cols-5 gap-1">
              {STATUSES.map((s, i) => (
                <button
                  key={s.key}
                  onClick={() => setStatus(s.key)}
                  className={`rounded-md border p-2 text-left transition hover:border-primary ${i <= idx ? "" : "opacity-50"} ${i === idx ? "ring-2 ring-primary" : ""}`}
                  style={i <= idx ? { background: `color-mix(in oklab, var(--status-${s.key}) 40%, transparent)` } : undefined}
                >
                  <div className="flex items-center gap-1 text-[11px] font-bold">
                    {i < idx ? <Check className="size-3" /> : <StatusDot status={s.key} />} {s.label}
                  </div>
                  <div className="text-[10px] text-muted-foreground">{s.desc}</div>
                </button>
              ))}
            </div>
            <Input placeholder="IPDP / gate review milestone (e.g. IPDP Gate 3) — recorded with next status change" value={gate} onChange={(e) => setGate(e.target.value)} />
          </section>

          <section className="space-y-3">
            <div className="flex items-end gap-2">
              <div className="flex-1 space-y-1">
                <Label>Owner</Label>
                <Input value={owner} onChange={(e) => setOwner(e.target.value)} placeholder="Unassigned" />
              </div>
              <Button variant="secondary" onClick={claim}><Hand className="size-4" /> Claim</Button>
            </div>
            <div className="space-y-1"><Label>Next action</Label><Input value={nextAction} onChange={(e) => setNextAction(e.target.value)} /></div>
            <div className="space-y-1"><Label>Notes</Label><Textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={3} /></div>
            <Button onClick={save}>Save changes</Button>
          </section>

          <section className="space-y-2">
            <h3 className="text-sm font-semibold">Evidence ({ev.length})</h3>
            {ev.map((e) => (
              <a key={e.id} href={e.url} target="_blank" rel="noreferrer" className="flex items-center gap-2 rounded-md border px-3 py-2 text-sm hover:bg-muted">
                <Link2 className="size-4 text-primary" />
                <span className="flex-1 truncate">{e.label}</span>
                <span className="text-xs text-muted-foreground">{e.created_by}</span>
                <ExternalLink className="size-3.5" />
              </a>
            ))}
            <div className="flex gap-2">
              <Input placeholder="Label" value={evLabel} onChange={(e) => setEvLabel(e.target.value)} />
              <Input placeholder="https://…" value={evUrl} onChange={(e) => setEvUrl(e.target.value)} />
              <Button size="icon" variant="secondary" onClick={addEvidence} aria-label="Attach evidence"><Plus className="size-4" /></Button>
            </div>
          </section>

          <section className="space-y-2">
            <h3 className="text-sm font-semibold">Attributes ({attrs.length})</h3>
            {attrs.map((a) => (
              <div key={a.id} className="flex items-center gap-2 rounded-md border px-3 py-2 text-sm">
                <span className="font-medium">{a.name}</span>
                <span className="flex-1 truncate text-muted-foreground">{a.value}</span>
                <select
                  value={a.status}
                  onChange={(e) => setAttrStatus(a, e.target.value as Status)}
                  className="rounded border bg-background px-1 py-0.5 text-xs"
                >
                  {STATUSES.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
                </select>
              </div>
            ))}
            <div className="flex gap-2">
              <Input placeholder="Attribute" value={attrName} onChange={(e) => setAttrName(e.target.value)} />
              <Input placeholder="Value" value={attrValue} onChange={(e) => setAttrValue(e.target.value)} />
              <Button size="icon" variant="secondary" onClick={addAttr} aria-label="Add attribute"><Plus className="size-4" /></Button>
            </div>
          </section>

          <section className="grid gap-4 sm:grid-cols-2">
            {[["Used by", parents], ["Depends on", children]].map(([t, list]) => (
              <div key={t as string} className="space-y-1">
                <h3 className="text-sm font-semibold">{t as string}</h3>
                {(list as Item[]).length === 0 && <p className="rounded border border-dashed border-mapping-border bg-mapping p-2 text-xs text-mapping-foreground">Mapping not provided</p>}
                {(list as Item[]).map((i) => (
                  <button key={i.id} onClick={() => onNavigate(i.id)} className="flex w-full items-center gap-2 rounded px-2 py-1 text-left text-sm hover:bg-muted">
                    <StatusDot status={i.status} /> <span className="truncate">{i.name}</span>
                  </button>
                ))}
              </div>
            ))}
          </section>

          <section className="space-y-2">
            <h3 className="text-sm font-semibold">Status history & gate reviews</h3>
            {hist.length === 0 && <p className="text-xs text-muted-foreground">No transitions recorded yet.</p>}
            <ol className="space-y-2 border-l pl-4">
              {hist.map((h) => (
                <li key={h.id} className="text-sm">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {h.from_status && <StatusBadge status={h.from_status} />}→<StatusBadge status={h.to_status} />
                    {h.gate && <span className="rounded bg-secondary px-1.5 text-xs font-semibold">{h.gate}</span>}
                  </div>
                  <p className="text-xs text-muted-foreground">{h.changed_by} · {new Date(h.created_at).toLocaleString()} {h.note ? `· ${h.note}` : ""}</p>
                </li>
              ))}
            </ol>
          </section>
        </div>
      </SheetContent>
    </Sheet>
  );
}
