import { Download, Info, Link2Off, UserX, X } from "lucide-react";
import { LAYERS, inDomain, missingMappingLayers, exportCSV, type Graph, type Item } from "@/lib/catalog";
import { StatusDot } from "./StatusBadge";
import { Button } from "@/components/ui/button";

type Props = {
  items: Item[]; // already scope-filtered
  graph: Graph;
  byId: Map<string, Item>;
  selectedId: string | null;
  selectedName?: string | undefined;
  highlight?: Set<string> | null;
  onSelect: (id: string | null) => void;
  onOpen: (id: string) => void;
};

export function Landscape({ items, graph, byId, selectedId, selectedName, highlight, onSelect, onOpen }: Props) {
  return (
    <div className="space-y-3">
      {selectedId && (
        <div className="flex items-center gap-2 rounded-lg border border-primary/30 bg-accent px-3 py-2 text-sm">
          <span className="text-muted-foreground">Showing everything connected to</span>
          <strong>{selectedName}</strong>
          <Button size="sm" variant="ghost" className="ml-auto h-7" onClick={() => onSelect(null)}>
            <X className="size-3.5" /> Show all
          </Button>
        </div>
      )}
      <div className="grid gap-4 lg:grid-cols-3">
        {LAYERS.map((layer) => {
          const layerItems = items.filter((i) => i.layer === layer.key);
          return (
            <section key={layer.key} className="flex flex-col gap-3">
              <header
                className="flex items-center justify-between rounded-xl px-4 py-3 text-on-layer shadow-sm"
                style={{ background: `var(--layer-${layer.key})` }}
              >
                <div>
                  <h2 className="text-base font-semibold uppercase tracking-wide">{layer.label}</h2>
                  <p className="text-xs opacity-80">
                    {layer.sub} · {layerItems.length} items
                  </p>
                </div>
                <Button variant="ghost" size="sm"
                  onClick={() => exportCSV(layer.key, layerItems)}
                  className="flex items-center gap-1 rounded-md px-2 py-1 text-xs font-bold uppercase opacity-90 hover:bg-on-layer/15"
                >
                  Download <Download className="size-3.5" />
                </Button>
              </header>
              {selectedId && layerItems.length === 0 && (
                <div className="flex min-h-28 items-center justify-center gap-2 rounded-lg border border-dashed border-mapping-border bg-mapping text-sm text-mapping-foreground">
                  <Link2Off className="size-4" /> {layer.label.replace(" Catalog", "")} mapping not provided
                </div>
              )}
              {layer.groups.map((g) => {
                const gi = layerItems.filter((i) =>
                  g.by === "domain" ? inDomain(i, g.key) : i.kind === g.key,
                );
                if (selectedId && gi.length === 0) return null;
                const tint = g.by === "domain" ? `var(--domain-${g.key})` : `var(--kind-${g.key})`;
                return (
                  <div key={g.key} className="rounded-xl p-3" style={{ background: tint, color: "var(--group-fg)" }}>
                    <div className="mb-2 flex items-center justify-between">
                      <h3 className="text-sm font-bold uppercase tracking-wide">{g.label}</h3>
                      <span className="text-xs font-semibold opacity-70">{gi.length}</span>
                    </div>
                    <div className="flex flex-col gap-1.5">
                      {gi.map((i) => {
                        const active = i.id === selectedId;
                        const dim = highlight && !highlight.has(i.id);
                        const missing = missingMappingLayers(i, graph, byId);
                        return (
                          <div
                            key={i.id}
                            className={`group flex items-center gap-2 rounded-lg bg-card/85 px-2.5 py-1.5 text-sm text-card-foreground shadow-xs transition hover:bg-card ${active ? "ring-2 ring-primary" : ""} ${dim ? "opacity-35" : ""}`}
                          >
                            <StatusDot status={i.status} />
                             <Button variant="ghost"
                               className="h-auto min-w-0 flex-1 justify-start whitespace-normal px-0 text-left font-medium"
                              onClick={() => onSelect(active ? null : i.id)}
                              title="Filter connected items"
                            >
                              {i.name}
                             </Button>
                             {missing.length > 0 && <span className="shrink-0 rounded bg-mapping p-1 text-mapping-foreground" title={`Mapping not provided: ${missing.join(", ")}`} aria-label={`Mapping not provided: ${missing.join(", ")}`}><Link2Off className="size-3.5" /></span>}
                            {!i.owner && <UserX className="size-3.5 text-destructive" aria-label="No owner" />}
                             <Button variant="ghost" size="icon"
                              onClick={() => onOpen(i.id)}
                               className="size-6 shrink-0 rounded p-0.5 text-muted-foreground hover:text-foreground"
                              aria-label={`Open ${i.name}`}
                            >
                              <Info className="size-4" />
                             </Button>
                          </div>
                        );
                      })}
                      {gi.length === 0 && <p className="text-xs opacity-60">No items in scope</p>}
                    </div>
                  </div>
                );
              })}
            </section>
          );
        })}
      </div>
    </div>
  );
}
