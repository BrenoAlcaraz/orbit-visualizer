// Catalog tools for the assistant. They read with the caller's Supabase client, so RLS applies.
// Only supplied relations are followed; nothing is inferred (AGENTS.md).

import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { Database } from "@/integrations/supabase/types";
import {
  DOMAINS,
  buildGraph,
  descendants,
  domainLabel,
  type Attribute,
  type Evidence,
  type Graph,
  type History,
  type Item,
  type Relation,
  type Status,
} from "@/lib/catalog";
import type { ToolDef } from "@/lib/ai/provider";

export type Db = SupabaseClient<Database>;

export type CatalogSnapshot = {
  items: Item[];
  byId: Map<string, Item>;
  graph: Graph;
  attributesByItem: Map<string, Attribute[]>;
  evidenceByItem: Map<string, Evidence[]>;
  historyByItem: Map<string, History[]>;
  /** Domain key → items in that domain scope (as the workspace domain filter shows them). */
  domainScope: (domainKey: string) => Set<string>;
};

// ---------- loading (paginated, stable order, like catalogQuery) ----------

const PAGE = 1000;
const CACHE_TTL_MS = 60_000;
const cache = new Map<string, { at: number; snapshot: Promise<CatalogSnapshot> }>();

/** Loads the catalog once per user per minute. The cache key is the user id, so RLS stays per user. */
export function loadCatalog(db: Db, cacheKey: string): Promise<CatalogSnapshot> {
  const hit = cache.get(cacheKey);
  if (hit && Date.now() - hit.at < CACHE_TTL_MS) return hit.snapshot;
  const snapshot = fetchCatalog(db);
  cache.set(cacheKey, { at: Date.now(), snapshot });
  snapshot.catch(() => cache.delete(cacheKey));
  if (cache.size > 200) cache.delete(cache.keys().next().value as string);
  return snapshot;
}

async function allRows<T>(
  page: (
    from: number,
    to: number,
  ) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>,
): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await page(from, from + PAGE - 1);
    if (error) throw new Error(error.message);
    rows.push(...(data ?? []));
    if ((data ?? []).length < PAGE) return rows;
  }
}

async function fetchCatalog(db: Db): Promise<CatalogSnapshot> {
  const [items, relations, attributes, evidence, history] = await Promise.all([
    allRows<Item>((f, t) => db.from("catalog_items").select("*").order("id").range(f, t)),
    allRows<Relation>((f, t) =>
      db.from("item_relations").select("*").order("parent_id").order("child_id").range(f, t),
    ),
    allRows<Attribute>((f, t) => db.from("item_attributes").select("*").order("id").range(f, t)),
    allRows<Evidence>((f, t) => db.from("item_evidence").select("*").order("id").range(f, t)),
    allRows<History>((f, t) => db.from("status_history").select("*").order("id").range(f, t)),
  ]);
  const graph = buildGraph(relations);
  const scopes = new Map<string, Set<string>>();
  const domainScope = (key: string): Set<string> => {
    let scope = scopes.get(key);
    if (!scope) {
      // Items tagged with the domain, plus everything below that domain's products (supplied edges only).
      scope = new Set<string>();
      for (const i of items) {
        if (
          !i.domain
            .split(",")
            .map((d) => d.trim())
            .includes(key)
        )
          continue;
        scope.add(i.id);
        if (i.layer === "product") descendants(graph, i.id).forEach((d) => scope!.add(d));
      }
      scopes.set(key, scope);
    }
    return scope;
  };
  return {
    items,
    byId: new Map(items.map((i) => [i.id, i])),
    graph,
    domainScope,
    attributesByItem: groupBy(attributes, (a) => a.item_id),
    evidenceByItem: groupBy(evidence, (e) => e.item_id),
    historyByItem: groupBy(history, (h) => h.item_id),
  };
}

function groupBy<T>(rows: T[], key: (r: T) => string): Map<string, T[]> {
  const m = new Map<string, T[]>();
  for (const r of rows) m.set(key(r), [...(m.get(key(r)) ?? []), r]);
  return m;
}

// ---------- shared helpers ----------

const STATUS_KEYS = ["simulated", "reviewed", "validated", "implemented", "operational"] as const;
const LAYER_KEYS = ["product", "service", "resource"] as const;
const KIND_KEYS = [
  "commercial",
  "functional",
  "equivalent",
  "cfs",
  "rfs",
  "shared",
  "physical",
  "logical",
  "function",
] as const;
const STATUS_FILTER = [...STATUS_KEYS, "unvalidated"] as const;

export type CompactItem = {
  id: string;
  name: string;
  layer: string;
  kind: string;
  domain: string;
  status: Status;
  owner: string | null;
};

function compact(i: Item): CompactItem {
  return {
    id: i.id,
    name: i.name,
    layer: i.layer,
    kind: i.kind,
    domain: domainLabel(i.domain),
    status: i.status,
    owner: i.owner,
  };
}

function expandStatuses(statuses: readonly string[] | undefined): Set<string> | null {
  if (!statuses?.length) return null;
  const out = new Set<string>();
  for (const s of statuses) {
    if (s === "unvalidated") ["simulated", "reviewed"].forEach((x) => out.add(x));
    else out.add(s);
  }
  return out;
}

function domainKey(input: string): string {
  const v = input.trim().toLowerCase();
  return (
    DOMAINS.find((d) => d.key === v || d.label.toLowerCase() === v)?.key ?? v.replace(/\s+/g, "_")
  );
}

type Filters = {
  layer?: string | undefined;
  kind?: string | undefined;
  status?: string[] | undefined;
  domain?: string | undefined;
  owner_missing?: boolean | undefined;
};

function matchesFilters(i: Item, f: Filters, c: CatalogSnapshot): boolean {
  const statuses = expandStatuses(f.status);
  if (f.layer && i.layer !== f.layer) return false;
  if (f.kind && i.kind !== f.kind) return false;
  if (statuses && !statuses.has(i.status)) return false;
  if (f.domain && !c.domainScope(domainKey(f.domain)).has(i.id)) return false;
  if (f.owner_missing === true && i.owner?.trim()) return false;
  if (f.owner_missing === false && !i.owner?.trim()) return false;
  return true;
}

const filterShape = {
  layer: z.enum(LAYER_KEYS).optional(),
  kind: z.enum(KIND_KEYS).optional(),
  status: z.array(z.enum(STATUS_FILTER)).max(6).optional(),
  domain: z.string().max(40).optional(),
  owner_missing: z.boolean().optional(),
};

const filterSchemaJson = {
  layer: { type: "string", enum: [...LAYER_KEYS] },
  kind: { type: "string", enum: [...KIND_KEYS] },
  status: {
    type: "array",
    items: { type: "string", enum: [...STATUS_FILTER] },
    description: '"unvalidated" = simulated or reviewed',
  },
  domain: {
    type: "string",
    description:
      "Media, Fixed Data, Mobility, Government, Future or Shared. Like the workspace filter: items of that domain plus the services and resources connected below its products.",
  },
  owner_missing: { type: "boolean", description: "true = only items without owner" },
};

// ---------- tools ----------

export type ToolContext = {
  catalog: () => Promise<CatalogSnapshot>;
};

export type ToolImpl = {
  def: ToolDef;
  run: (args: unknown, ctx: ToolContext) => Promise<unknown>;
};

const searchArgs = z.object({
  query: z.string().max(200).optional(),
  ...filterShape,
  limit: z.number().int().min(1).max(25).optional(),
});

const searchCatalog: ToolImpl = {
  def: {
    name: "search_catalog",
    description:
      "Find catalog items by name, alias or id, and/or by filters. Without query, lists items matching the filters. Returns total count and up to `limit` items.",
    parameters: {
      type: "object",
      properties: {
        query: { type: "string", description: "Name, alias or id (partial allowed)" },
        ...filterSchemaJson,
        limit: { type: "integer", minimum: 1, maximum: 25 },
      },
      additionalProperties: false,
    },
  },
  async run(raw, ctx) {
    const a = searchArgs.parse(raw);
    const c = await ctx.catalog();
    const { items } = c;
    const q = a.query?.trim().toLowerCase() ?? "";
    const tokens = q.split(/\s+/).filter(Boolean);
    const scored: { item: Item; score: number }[] = [];
    for (const i of items) {
      if (!matchesFilters(i, a, c)) continue;
      if (!q) {
        scored.push({ item: i, score: 0 });
        continue;
      }
      const names = [i.name, ...i.aliases].map((n) => n.toLowerCase());
      let score = 0;
      if (i.id.toLowerCase() === q || names.includes(q)) score = 4;
      else if (names.some((n) => n.startsWith(q))) score = 3;
      else if (names.some((n) => n.includes(q)) || i.id.toLowerCase().includes(q)) score = 2;
      else if (tokens.length > 1 && names.some((n) => tokens.every((t) => n.includes(t))))
        score = 1;
      if (score) scored.push({ item: i, score });
    }
    scored.sort((x, y) => y.score - x.score || x.item.name.localeCompare(y.item.name));
    const limit = a.limit ?? 15;
    return {
      total: scored.length,
      returned: Math.min(limit, scored.length),
      items: scored.slice(0, limit).map((s) => compact(s.item)),
    };
  },
};

const getItemArgs = z.object({ id: z.string().min(1).max(200) });

const getItem: ToolImpl = {
  def: {
    name: "get_item",
    description:
      "Full details of one catalog item by id: description, aliases, owner, next action, notes, attributes, evidence, direct parents (used by) and children (depends on), recent status history.",
    parameters: {
      type: "object",
      properties: { id: { type: "string" } },
      required: ["id"],
      additionalProperties: false,
    },
  },
  async run(raw, ctx) {
    const { id } = getItemArgs.parse(raw);
    const c = await ctx.catalog();
    const i = c.byId.get(id);
    if (!i) return { error: `No item with id "${id}". Use search_catalog to find the id.` };
    const parents = c.graph.parents.get(id) ?? [];
    const children = c.graph.children.get(id) ?? [];
    const attrs = c.attributesByItem.get(id) ?? [];
    const evidence = c.evidenceByItem.get(id) ?? [];
    const history = [...(c.historyByItem.get(id) ?? [])]
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .slice(0, 5);
    const link = (ids: string[]) =>
      ids
        .slice(0, 15)
        .map((x) => c.byId.get(x))
        .filter((x): x is Item => !!x)
        .map(compact);
    return {
      ...compact(i),
      description: i.description,
      aliases: i.aliases,
      next_action: i.next_action,
      notes: i.notes,
      equivalent_of: i.equivalent_of,
      monthly_cost: i.monthly_cost,
      tax_category: i.tax_category,
      attributes: {
        total: attrs.length,
        items: attrs.slice(0, 30).map((a) => ({ name: a.name, value: a.value, status: a.status })),
      },
      evidence: {
        total: evidence.length,
        items: evidence.slice(0, 5).map((e) => ({ label: e.label, url: e.url })),
      },
      used_by: { total: parents.length, items: link(parents) },
      depends_on: { total: children.length, items: link(children) },
      status_history: history.map((h) => ({
        from: h.from_status,
        to: h.to_status,
        gate: h.gate,
        at: h.created_at,
      })),
    };
  },
};

const depArgs = z.object({
  id: z.string().min(1).max(200),
  direction: z.enum(["up", "down"]),
  max_depth: z.number().int().min(1).max(20).optional(),
  ...filterShape,
  limit: z.number().int().min(1).max(50).optional(),
});

const getDependencies: ToolImpl = {
  def: {
    name: "get_dependencies",
    description:
      'Follow relations transitively from one item. direction "up" = what depends on it (ancestors, impact of a change). direction "down" = what it is made of (descendants). Filters apply to the returned items. Returns totals by layer and status and up to `limit` items with their depth.',
    parameters: {
      type: "object",
      properties: {
        id: { type: "string" },
        direction: { type: "string", enum: ["up", "down"] },
        max_depth: { type: "integer", minimum: 1, maximum: 20 },
        ...filterSchemaJson,
        limit: { type: "integer", minimum: 1, maximum: 50 },
      },
      required: ["id", "direction"],
      additionalProperties: false,
    },
  },
  async run(raw, ctx) {
    const a = depArgs.parse(raw);
    const c = await ctx.catalog();
    const root = c.byId.get(a.id);
    if (!root) return { error: `No item with id "${a.id}". Use search_catalog to find the id.` };
    const edges = a.direction === "up" ? c.graph.parents : c.graph.children;
    const depth = new Map<string, number>();
    let frontier = [a.id];
    for (let d = 1; frontier.length && d <= (a.max_depth ?? 20); d++) {
      const next: string[] = [];
      for (const n of frontier) {
        for (const m of edges.get(n) ?? []) {
          if (m === a.id || depth.has(m)) continue;
          depth.set(m, d);
          next.push(m);
        }
      }
      frontier = next;
    }
    const found = [...depth.entries()]
      .map(([id, d]) => ({ item: c.byId.get(id), depth: d }))
      .filter((x): x is { item: Item; depth: number } => !!x.item && matchesFilters(x.item, a, c))
      .sort((x, y) => x.depth - y.depth || x.item.name.localeCompare(y.item.name));
    const count = (key: (i: Item) => string) =>
      found.reduce<Record<string, number>>(
        (acc, x) => ((acc[key(x.item)] = (acc[key(x.item)] ?? 0) + 1), acc),
        {},
      );
    const limit = a.limit ?? 25;
    return {
      root: compact(root),
      direction:
        a.direction === "up" ? "depends on root (ancestors)" : "root is made of (descendants)",
      total: found.length,
      by_layer: count((i) => i.layer),
      by_status: count((i) => i.status),
      returned: Math.min(limit, found.length),
      items: found.slice(0, limit).map((x) => ({ ...compact(x.item), depth: x.depth })),
    };
  },
};

const statsArgs = z.object({
  ...filterShape,
  group_by: z.enum(["status", "layer", "kind", "domain", "owner"]).optional(),
});

const catalogStats: ToolImpl = {
  def: {
    name: "catalog_stats",
    description:
      "Counts of catalog items matching the filters, grouped by status, layer, kind, domain or owner (owner = with/without owner). Use for 'how many' questions.",
    parameters: {
      type: "object",
      properties: {
        ...filterSchemaJson,
        group_by: { type: "string", enum: ["status", "layer", "kind", "domain", "owner"] },
      },
      additionalProperties: false,
    },
  },
  async run(raw, ctx) {
    const a = statsArgs.parse(raw);
    const c = await ctx.catalog();
    const matched = c.items.filter((i) => matchesFilters(i, a, c));
    const groups: Record<string, number> = {};
    const add = (k: string) => (groups[k] = (groups[k] ?? 0) + 1);
    for (const i of matched) {
      switch (a.group_by ?? "status") {
        case "status":
          add(i.status);
          break;
        case "layer":
          add(i.layer);
          break;
        case "kind":
          add(i.kind);
          break;
        case "domain":
          i.domain.split(",").forEach((d) => add(domainLabel(d.trim())));
          break;
        case "owner":
          add(i.owner?.trim() ? "with owner" : "without owner");
          break;
      }
    }
    return { total: matched.length, group_by: a.group_by ?? "status", groups };
  },
};

export const CATALOG_TOOLS: ToolImpl[] = [searchCatalog, getItem, getDependencies, catalogStats];

/** Item ids that appear anywhere in a tool result (used for grounding). */
export function collectItemIds(
  result: unknown,
  known: Map<string, Item> | null,
  out: Set<string>,
): void {
  if (Array.isArray(result)) result.forEach((r) => collectItemIds(r, known, out));
  else if (result && typeof result === "object") {
    const r = result as Record<string, unknown>;
    if (
      typeof r["id"] === "string" &&
      typeof r["layer"] === "string" &&
      (!known || known.has(r["id"]))
    ) {
      out.add(r["id"]);
    }
    Object.values(r).forEach((v) => collectItemIds(v, known, out));
  }
}
