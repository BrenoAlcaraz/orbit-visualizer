import { useMemo, useState } from "react";
import { AlertTriangle, ChevronRight, FileDown, Hand } from "lucide-react";
import {
  DOMAINS, LAYERS, STATUSES, ancestors, descendants, domainLabel, exportCSV, exportReport, KIND_LABEL,
  type Attribute, type Evidence, type Graph, type Item, type Layer,
} from "@/lib/catalog";
import { leadershipDepth, leadershipMetrics } from "@/lib/catalog-metrics";
import { psrCatalog } from "@/lib/catalog-presentation";
import type { CatalogSelection } from "@/lib/catalog-selection";
import { GroupedLandscape } from "./GroupedLandscape";
import { StatusBadge, StatusDot } from "./StatusBadge";
import { ImpactGraph } from "./ImpactGraph";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

const card = "rounded-xl border bg-card p-5";

function Bar({ items }: { items: Item[] }) {
  const n = items.length || 1;
  return (
    <div className="flex h-3 w-full overflow-hidden rounded-full bg-muted">
      {STATUSES.map((s) => {
        const c = items.filter((i) => i.status === s.key).length;
        return c ? <div key={s.key} title={`${s.label}: ${c}`} style={{ width: `${(c / n) * 100}%`, background: `var(--status-${s.key})` }} /> : null;
      })}
    </div>
  );
}

function ItemPicker({ items, value, onChange, placeholder }: { items: Item[]; value: string | null; onChange: (v: string) => void; placeholder: string }) {
  return (
    <Select value={value ?? ""} onValueChange={onChange}>
      <SelectTrigger className="w-full max-w-md bg-card"><SelectValue placeholder={placeholder} /></SelectTrigger>
      <SelectContent>
        {LAYERS.map((l) => (
          <div key={l.key}>
            <div className="px-2 py-1 text-[10px] font-bold uppercase text-muted-foreground">{l.label}</div>
            {items.filter((i) => i.layer === l.key).map((i) => <SelectItem key={i.id} value={i.id}>{i.name}</SelectItem>)}
          </div>
        ))}
      </SelectContent>
    </Select>
  );
}

export function LeadershipView({ items: sourceItems, evidence, attributes, layer, onOpen, onSelect, onGroup, selection, domain, graph, byId }: { items: Item[]; evidence: Evidence[]; attributes: Attribute[]; layer?: Layer | undefined; onOpen: (id: string) => void; onSelect: (id: string) => void; onGroup: (selection: CatalogSelection) => void; selection: CatalogSelection | null; domain: string | null; graph: Graph; byId: Map<string, Item> }) {
  const { items, total, livePercent, missingOwner } = leadershipMetrics(layer ? sourceItems : psrCatalog(sourceItems, attributes), layer);
  const layerLabel = LAYERS.find((entry) => entry.key === layer)?.label ?? "Catalog items";
  const depth = leadershipDepth(selection, layer);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-x-8 gap-y-3 border-b px-3 py-3">
        {[[layerLabel, total], ["Implemented or live", `${livePercent}%`], ["Missing owner", missingOwner]].map(([k, v]) => (
          <div key={k} className="min-w-0"><div className="text-xs uppercase text-muted-foreground">{k}</div><div className="font-display text-3xl font-semibold">{v}</div></div>
        ))}
        <Button className="ml-auto shrink-0" variant="outline" onClick={() => exportReport(items, evidence)}><FileDown className="size-4" /> Executive report</Button>
      </div>
      <GroupedLandscape items={items} attributes={attributes} graph={graph} byId={byId} domain={domain} activeLayer={layer} selectionKey={selection?.key} hasSelection={Boolean(domain || selection)} showItems={depth !== "groups"} showAttributes={depth === "attributes"} leadership onSelect={onSelect} onOpen={onOpen} onGroup={onGroup} />
    </div>
  );
}

function TraceNode({ id, graph, byId, depth, onOpen, seen }: { id: string; graph: Graph; byId: Map<string, Item>; depth: number; onOpen: (id: string) => void; seen: Set<string> }) {
  const item = byId.get(id);
  if (!item) return null;
  const kids = graph.children.get(id) ?? [];
  const repeat = seen.has(id);
  const next = new Set(seen).add(id);
  return (
    <div style={{ marginLeft: depth ? 20 : 0 }} className={depth ? "border-l pl-3" : ""}>
      <button onClick={() => onOpen(id)} className="my-0.5 flex items-center gap-2 rounded-md px-2 py-1 text-left text-sm hover:bg-muted">
        {depth > 0 && <ChevronRight className="size-3 text-muted-foreground" />}
        <span className="rounded px-1.5 text-[10px] font-bold uppercase text-on-layer" style={{ background: `var(--layer-${item.layer})` }}>{KIND_LABEL[item.kind]}</span>
        <span className="font-medium">{item.name}</span>
        <StatusBadge status={item.status} />
      </button>
      {!repeat && kids.map((k) => <TraceNode key={k} id={k} graph={graph} byId={byId} depth={depth + 1} onOpen={onOpen} seen={next} />)}
    </div>
  );
}

export function ProductTrace({ items, graph, byId, onOpen }: { items: Item[]; graph: Graph; byId: Map<string, Item>; onOpen: (id: string) => void }) {
  const products = items.filter((i) => i.layer === "product");
  const [pid, setPid] = useState<string | null>(products[0]?.id ?? null);
  const d = pid ? descendants(graph, pid) : new Set<string>();
  const dItems = [...d].map((x) => byId.get(x)!).filter(Boolean);
  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-2xl font-semibold">What is my product made of?</h2>
        <p className="text-muted-foreground">Trace features to services and the resources that realize them.</p>
      </div>
      <ItemPicker items={products} value={pid} onChange={setPid} placeholder="Pick a product" />
      {pid && (
        <div className="grid gap-4 lg:grid-cols-[2fr_1fr]">
          <div className={card}><TraceNode id={pid} graph={graph} byId={byId} depth={0} onOpen={onOpen} seen={new Set()} /></div>
          <div className={`${card} space-y-3`}>
            <h3 className="font-semibold">Composition</h3>
            {["cfs", "rfs", "shared", "physical", "logical", "function"].map((k) => (
              <div key={k} className="flex justify-between text-sm"><span>{KIND_LABEL[k]}</span><span className="font-semibold">{dItems.filter((i) => i.kind === k).length}</span></div>
            ))}
            <Bar items={dItems} />
            <Button variant="outline" size="sm" onClick={() => exportCSV(`bom-${pid}`, [byId.get(pid)!, ...dItems])}><FileDown className="size-4" /> Download bill of materials</Button>
          </div>
        </div>
      )}
    </div>
  );
}

export function ArchitectureView({ items, graph, byId, onOpen, initial }: { items: Item[]; graph: Graph; byId: Map<string, Item>; onOpen: (id: string) => void; initial: string | null }) {
  const [fid, setFid] = useState<string | null>(initial ?? "r-betzdorf");
  const focus = fid ? byId.get(fid) : undefined;
  const imp = fid ? [...ancestors(graph, fid)].map((x) => byId.get(x)!).filter(Boolean) : [];
  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-2xl font-semibold">What changes if this is modified?</h2>
        <p className="text-muted-foreground">Change impact analysis: ripple effects upstream, dependencies downstream.</p>
      </div>
      <ItemPicker items={items} value={fid} onChange={setFid} placeholder="Pick a resource or service to change" />
      {focus && (
        <>
          <div className="grid gap-4 sm:grid-cols-3">
            {LAYERS.map((l) => (
              <div key={l.key} className={card}>
                <div className="text-xs uppercase text-muted-foreground">Impacted {l.key}s</div>
                <div className="font-display text-3xl font-semibold">{imp.filter((i) => i.layer === l.key).length}</div>
              </div>
            ))}
          </div>
          <ImpactGraph focus={focus} graph={graph} byId={byId} onOpen={onOpen} />
          {imp.some((i) => i.status === "operational") && (
            <p className="flex items-center gap-2 rounded-lg border border-impact/40 bg-impact/10 p-3 text-sm">
              <AlertTriangle className="size-4 text-impact" /> {imp.filter((i) => i.status === "operational").length} operational items would be affected — a change review is recommended.
            </p>
          )}
        </>
      )}
    </div>
  );
}

export function FinanceView({ items, graph, byId, onOpen }: { items: Item[]; graph: Graph; byId: Map<string, Item>; onOpen: (id: string) => void }) {
  const rows = useMemo(() => {
    const products = items.filter((i) => i.layer === "product" && i.kind !== "equivalent");
    return products.map((p) => {
      let shared = 0;
      for (const d of descendants(graph, p.id)) {
        const it = byId.get(d);
        if (!it?.monthly_cost) continue;
        const users = [...ancestors(graph, d)].filter((a) => byId.get(a)?.layer === "product").length || 1;
        shared += Number(it.monthly_cost) / users;
      }
      return { p, own: Number(p.monthly_cost ?? 0), shared, total: Number(p.monthly_cost ?? 0) + shared };
    }).sort((a, b) => b.total - a.total);
  }, [items, graph, byId]);
  const fmt = (n: number) => `€${Math.round(n / 1000).toLocaleString()}k`;
  const missingTax = items.filter((i) => i.layer !== "resource" && !i.tax_category);
  const max = Math.max(...rows.map((r) => r.total), 1);
  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-2xl font-semibold">What needs cost or tax granularity?</h2>
        <p className="text-muted-foreground">Illustrative monthly cost-to-serve: own cost plus shared service cost allocated across the products that use it.</p>
      </div>
      <div className={`${card} overflow-x-auto`}>
        <table className="w-full text-sm">
          <thead className="text-left text-xs uppercase text-muted-foreground"><tr><th className="py-2">Product</th><th>Domain</th><th>Tax category</th><th className="text-right">Own</th><th className="text-right">Allocated</th><th className="w-1/4 pl-4">Cost-to-serve</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.p.id} className="cursor-pointer border-t hover:bg-muted/60" onClick={() => onOpen(r.p.id)}>
                <td className="py-2 font-medium">{r.p.name}</td>
                <td className="text-muted-foreground">{domainLabel(r.p.domain)}</td>
                <td>{r.p.tax_category ?? <span className="text-destructive">Missing</span>}</td>
                <td className="text-right tabular-nums">{fmt(r.own)}</td>
                <td className="text-right tabular-nums">{fmt(r.shared)}</td>
                <td className="pl-4"><div className="flex items-center gap-2"><div className="h-2 rounded-full bg-primary" style={{ width: `${(r.total / max) * 100}%` }} /><span className="text-xs tabular-nums">{fmt(r.total)}</span></div></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className={card}>
        <h3 className="mb-2 font-semibold">Items missing tax granularity ({missingTax.length})</h3>
        <div className="flex flex-wrap gap-2">{missingTax.map((i) => <button key={i.id} onClick={() => onOpen(i.id)} className="rounded-full border px-3 py-1 text-xs hover:bg-muted">{i.name}</button>)}</div>
      </div>
    </div>
  );
}

export function ProgramView({ items, evidence, onOpen, onClaim }: { items: Item[]; evidence: Evidence[]; onOpen: (id: string) => void; onClaim: (id: string) => void }) {
  const ev = new Set(evidence.map((e) => e.item_id));
  const [filter, setFilter] = useState<"all" | "owner" | "unvalidated" | "evidence">("all");
  const queue = items
    .map((i) => ({ i, issues: [!i.owner && "No owner", (i.status === "simulated" || i.status === "reviewed") && "Not validated", !ev.has(i.id) && "No evidence"].filter(Boolean) as string[] }))
    .filter(({ i, issues }) =>
      filter === "all" ? issues.length :
      filter === "owner" ? !i.owner :
      filter === "unvalidated" ? i.status === "simulated" || i.status === "reviewed" : !ev.has(i.id))
    .sort((a, b) => b.issues.length - a.issues.length);
  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-2xl font-semibold">What should we work on next?</h2>
        <p className="text-muted-foreground">Owners, evidence and next actions — claim an item to take responsibility.</p>
      </div>
      <div className="flex flex-wrap gap-2">
        {([["all", "All gaps"], ["owner", "Missing owner"], ["unvalidated", "Unvalidated"], ["evidence", "Pending evidence"]] as const).map(([k, l]) => (
          <Button key={k} size="sm" variant={filter === k ? "default" : "outline"} onClick={() => setFilter(k)}>{l}</Button>
        ))}
      </div>
      <div className={`${card} divide-y p-0`}>
        {queue.map(({ i, issues }) => (
          <div key={i.id} className="flex flex-wrap items-center gap-3 px-4 py-2.5">
            <StatusBadge status={i.status} />
            <button onClick={() => onOpen(i.id)} className="min-w-0 flex-1 text-left">
              <div className="truncate text-sm font-medium">{i.name}</div>
              <div className="text-xs text-muted-foreground">{i.layer} · {i.next_action ?? "No next action"}</div>
            </button>
            <div className="flex gap-1">{issues.map((x) => <span key={x} className="rounded bg-impact/15 px-1.5 py-0.5 text-[11px] font-semibold">{x}</span>)}</div>
            {!i.owner && <Button size="sm" variant="secondary" onClick={() => onClaim(i.id)}><Hand className="size-3.5" /> Claim</Button>}
          </div>
        ))}
        {queue.length === 0 && <p className="p-4 text-sm text-muted-foreground">Nothing left in this queue.</p>}
      </div>
    </div>
  );
}
