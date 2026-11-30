import { useMemo } from "react";
import { ancestors, descendants, type Graph, type Item, type Layer } from "@/lib/catalog";
import { StatusDot } from "./StatusBadge";
import { Button } from "@/components/ui/button";

const COLS: Layer[] = ["product", "service", "resource"];
const COL_W = 260, GAP = 90, ROW = 40, PAD = 36;

export function ImpactGraph({ focus, graph, byId, onOpen }: { focus: Item; graph: Graph; byId: Map<string, Item>; onOpen: (id: string) => void }) {
  const { nodes, edges, height, impacted, deps } = useMemo(() => {
    const impacted = ancestors(graph, focus.id);
    const deps = descendants(graph, focus.id);
    const ids = [focus.id, ...impacted, ...deps];
    const pos = new Map<string, { x: number; y: number }>();
    const nodes: { item: Item; x: number; y: number }[] = [];
    COLS.forEach((layer, c) => {
      const col = ids
        .map((id) => byId.get(id))
        .filter((i): i is Item => !!i && i.layer === layer)
        .sort((a, b) => a.kind.localeCompare(b.kind) || a.name.localeCompare(b.name));
      col.forEach((item, r) => {
        const p = { x: c * (COL_W + GAP), y: PAD + r * ROW };
        pos.set(item.id, p);
        nodes.push({ item, ...p });
      });
    });
    const set = new Set(ids);
    const edges: { from: { x: number; y: number }; to: { x: number; y: number }; up: boolean; key: string }[] = [];
    for (const id of set) {
      for (const ch of graph.children.get(id) ?? []) {
        if (!set.has(ch)) continue;
        const a = pos.get(id), b = pos.get(ch);
        if (!a || !b) continue;
        edges.push({ from: a, to: b, up: impacted.has(id), key: id + ch });
      }
    }
    const height = Math.max(...nodes.map((n) => n.y), PAD) + ROW + 10;
    return { nodes, edges, height, impacted, deps };
  }, [focus, graph, byId]);

  const width = COLS.length * COL_W + (COLS.length - 1) * GAP;
  return (
    <div className="overflow-x-auto rounded-xl border bg-card p-4">
      <div className="mb-2 flex flex-wrap gap-4 text-xs text-muted-foreground">
        <span className="flex items-center gap-1.5"><span className="size-3 rounded bg-impact" /> Impacted upstream ({impacted.size})</span>
        <span className="flex items-center gap-1.5"><span className="size-3 rounded bg-primary" /> Changed item</span>
        <span className="flex items-center gap-1.5"><span className="size-3 rounded border-2 border-border" /> Dependencies ({deps.size})</span>
      </div>
      <svg width={width} height={height} className="block">
        {COLS.map((l, c) => (
          <text key={l} x={c * (COL_W + GAP)} y={14} className="fill-muted-foreground text-[11px] font-bold uppercase">
            {l}s
          </text>
        ))}
        {COLS.filter((l) => !nodes.some((n) => n.item.layer === l)).map((l) => (
          <foreignObject key={`missing-${l}`} x={COLS.indexOf(l) * (COL_W + GAP)} y={PAD} width={COL_W} height={ROW}>
            <div className="rounded-md border border-dashed border-mapping-border bg-mapping px-2 py-2 text-xs text-mapping-foreground">Mapping not provided</div>
          </foreignObject>
        ))}
        {edges.map((e) => {
          const x1 = e.from.x + COL_W, y1 = e.from.y + 15, x2 = e.to.x, y2 = e.to.y + 15;
          const same = e.from.x === e.to.x;
          const d = same
            ? `M${e.from.x + COL_W} ${y1} C ${e.from.x + COL_W + 40} ${y1}, ${e.from.x + COL_W + 40} ${y2}, ${e.from.x + COL_W} ${y2}`
            : `M${x1} ${y1} C ${x1 + GAP / 2} ${y1}, ${x2 - GAP / 2} ${y2}, ${x2} ${y2}`;
          return <path key={e.key} d={d} fill="none" strokeWidth={1.5} className={e.up ? "stroke-impact" : "stroke-border"} />;
        })}
        {nodes.map(({ item, x, y }) => {
          const isFocus = item.id === focus.id;
          const isImp = impacted.has(item.id);
          return (
            <foreignObject key={item.id} x={x} y={y} width={COL_W} height={30}>
              <Button variant="ghost"
                onClick={() => onOpen(item.id)}
                className={`flex h-[30px] w-full items-center gap-2 rounded-md border px-2 text-left text-xs font-medium ${isFocus ? "border-primary bg-primary text-primary-foreground" : isImp ? "border-impact bg-impact/15" : "bg-background"}`}
              >
                <StatusDot status={item.status} />
                <span className="truncate">{item.name}</span>
              </Button>
            </foreignObject>
          );
        })}
      </svg>
    </div>
  );
}
