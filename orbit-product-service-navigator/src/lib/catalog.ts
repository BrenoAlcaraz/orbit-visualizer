import type { Database } from "@/integrations/supabase/types";

export type Status = Database["public"]["Enums"]["maturity_status"];
export type Item = Database["public"]["Tables"]["catalog_items"]["Row"];
export type Relation = Database["public"]["Tables"]["item_relations"]["Row"];
export type Evidence = Database["public"]["Tables"]["item_evidence"]["Row"];
export type History = Database["public"]["Tables"]["status_history"]["Row"];
export type Attribute = Database["public"]["Tables"]["item_attributes"]["Row"];
export type Layer = "product" | "service" | "resource";

export const STATUSES: { key: Status; label: string; desc: string }[] = [
  { key: "simulated", label: "Simulated", desc: "Concept available" },
  { key: "reviewed", label: "Reviewed", desc: "Owner engaged" },
  { key: "validated", label: "Validated", desc: "Content accepted" },
  { key: "implemented", label: "Implemented", desc: "Built in target system" },
  { key: "operational", label: "Operational", desc: "In active use" },
];
export const statusIndex = (s: Status) => STATUSES.findIndex((x) => x.key === s);
export const statusLabel = (s: Status) => STATUSES.find((x) => x.key === s)?.label ?? s;

export const DOMAINS = [
  { key: "media", label: "Media" },
  { key: "fixed_data", label: "Fixed Data" },
  { key: "mobility", label: "Mobility" },
  { key: "government", label: "Government" },
  { key: "future", label: "Future" },
] as const;
export const domainLabel = (d: string) =>
  d.split(",").map((key) => DOMAINS.find((x) => x.key === key.trim())?.label ?? (key === "shared" ? "Shared" : key)).join(", ");

export const inDomain = (item: Item, domain: string) => item.domain.split(",").map((d) => d.trim()).includes(domain);

export function missingMappingLayers(item: Item, graph: Graph, byId: Map<string, Item>): Layer[] {
  const ids = connected(graph, item.id);
  const layers = new Set([...ids].map((id) => byId.get(id)?.layer));
  return (["product", "service", "resource"] as Layer[]).filter((layer) => layer !== item.layer && !layers.has(layer));
}

export const LAYERS: {
  key: Layer;
  label: string;
  sub: string;
  groups: { key: string; label: string; by: "domain" | "kind" }[];
}[] = [
  {
    key: "product",
    label: "Standard Products",
    sub: "that we offer to customers",
    groups: DOMAINS.map((d) => ({ key: d.key, label: d.label, by: "domain" as const })),
  },
  {
    key: "service",
    label: "Standard Services",
    sub: "that deliver Products",
    groups: [
      { key: "cfs", label: "All CFS", by: "kind" },
      { key: "rfs", label: "All RFS", by: "kind" },
      { key: "shared", label: "Shared Services", by: "kind" },
    ],
  },
  {
    key: "resource",
    label: "Standard Resources",
    sub: "that constitute Services",
    groups: [
      { key: "physical", label: "Physical", by: "kind" },
      { key: "logical", label: "Logical", by: "kind" },
      { key: "function", label: "Functions", by: "kind" },
    ],
  },
];

export const KIND_LABEL: Record<string, string> = {
  commercial: "Commercial",
  functional: "Functional",
  equivalent: "Equivalent",
  cfs: "CFS",
  rfs: "RFS",
  shared: "Shared",
  physical: "Physical",
  logical: "Logical",
  function: "Function",
};

export type Graph = { children: Map<string, string[]>; parents: Map<string, string[]> };

export function buildGraph(relations: Relation[]): Graph {
  const children = new Map<string, string[]>();
  const parents = new Map<string, string[]>();
  for (const r of relations) {
    children.set(r.parent_id, [...(children.get(r.parent_id) ?? []), r.child_id]);
    parents.set(r.child_id, [...(parents.get(r.child_id) ?? []), r.parent_id]);
  }
  return { children, parents };
}

function walk(start: string, map: Map<string, string[]>) {
  const seen = new Set<string>();
  const q = [...(map.get(start) ?? [])];
  while (q.length) {
    const n = q.shift();
    if (n === undefined) break;
    if (seen.has(n)) continue;
    seen.add(n);
    q.push(...(map.get(n) ?? []));
  }
  return seen;
}
export const descendants = (g: Graph, id: string) => walk(id, g.children);
export const ancestors = (g: Graph, id: string) => walk(id, g.parents);
export function connected(g: Graph, id: string) {
  return new Set([id, ...descendants(g, id), ...ancestors(g, id)]);
}

export function download(filename: string, content: string, mime = "text/plain") {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

const esc = (v: unknown) => {
  const s = Array.isArray(v) ? v.join("; ") : v == null ? "" : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
export function toCSV(items: Item[]) {
  const cols: (keyof Item)[] = [
    "id", "layer", "kind", "domain", "name", "status", "owner", "next_action",
    "aliases", "monthly_cost", "tax_category", "description",
  ];
  return [cols.join(","), ...items.map((i) => cols.map((c) => esc(i[c])).join(","))].join("\n");
}

export function exportCSV(name: string, items: Item[]) {
  download(`psr-${name}.csv`, toCSV(items), "text/csv");
}
export function exportJSON(name: string, items: Item[], relations: Relation[]) {
  const ids = new Set(items.map((i) => i.id));
  const rels = relations.filter((r) => ids.has(r.parent_id) && ids.has(r.child_id));
  download(
    `psr-${name}.json`,
    JSON.stringify({ exported_at: new Date().toISOString(), items, relations: rels }, null, 2),
    "application/json",
  );
}
export function exportReport(items: Item[], evidence: Evidence[]) {
  const rows = (layer: Layer) =>
    STATUSES.map((s) => `<td>${items.filter((i) => i.layer === layer && i.status === s.key).length}</td>`).join("");
  const blockers = items.filter((i) => !i.owner || i.status === "simulated");
  const evIds = new Set(evidence.map((e) => e.item_id));
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>P-S-R Executive Report</title>
<style>body{font-family:system-ui;margin:40px;color:#1d1433}h1{color:#4a1789}table{border-collapse:collapse;margin:12px 0}td,th{border:1px solid #ddd;padding:6px 10px;text-align:left;font-size:13px}th{background:#f3eefa}</style></head><body>
<h1>P-S-R Simulator — Executive Report</h1><p>Generated ${new Date().toLocaleString()}</p>
<h2>Catalog scope & maturity</h2><table><tr><th>Layer</th>${STATUSES.map((s) => `<th>${s.label}</th>`).join("")}</tr>
<tr><td>Products</td>${rows("product")}</tr><tr><td>Services</td>${rows("service")}</tr><tr><td>Resources</td>${rows("resource")}</tr></table>
<h2>Blockers (${blockers.length})</h2><table><tr><th>Item</th><th>Layer</th><th>Status</th><th>Owner</th><th>Evidence</th><th>Next action</th></tr>
${blockers.map((b) => `<tr><td>${b.name}</td><td>${b.layer}</td><td>${statusLabel(b.status)}</td><td>${b.owner ?? "<b>Missing</b>"}</td><td>${evIds.has(b.id) ? "Yes" : "None"}</td><td>${b.next_action ?? ""}</td></tr>`).join("")}</table>
</body></html>`;
  download("psr-executive-report.html", html, "text/html");
}
