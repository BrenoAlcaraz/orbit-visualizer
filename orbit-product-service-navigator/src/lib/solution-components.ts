import source from "./solution-component-source.json";
import { connected, type Attribute, type Graph, type Item } from "./catalog";
import { productLineNames } from "./catalog-groups";
import { solutionProducts } from "./catalog-solutions";

const key = (value: string) => value.trim().toLowerCase();
export function solutionComponents(items: Item[], attributes: Attribute[], graph: Graph, standardIds: string[] | null): Item[] {
  const allowed = new Set(solutionProducts(items, attributes, graph, standardIds).map((item) => item.id));
  const standards = items.filter((item) => standardIds?.includes(item.id));
  const names = new Map<string, Set<string>>();
  for (const item of items.filter((item) => item.layer === "product" && !source.components.some((row) => row.id === item.id))) {
    for (const name of [item.name, ...item.aliases]) names.set(key(name), new Set([...(names.get(key(name)) ?? []), item.id]));
  }
  for (const row of source.components) {
    if (standardIds && productLineNames(row.bundles).some((name) => {
      const ids = names.get(key(name));
      return ids?.size === 1 && standards.some((item) => ids.has(item.id));
    })) allowed.add(row.id);
  }
  return source.components.flatMap((row) => {
    const item = items.find((item) => item.id === row.id);
    return item && allowed.has(row.id) ? [{ ...item, name: row.name.trim() }] : [];
  });
}

export function solutionComponentScope(components: Item[], items: Item[], attributes: Attribute[], graph: Graph): Item[] {
  const keep = new Set<string>();
  for (const component of components) {
    connected(graph, component.id).forEach((id) => keep.add(id));
    const row = source.components.find((row) => row.id === component.id);
    if (!row) continue;
    const bundles = new Set(productLineNames(row.bundles).map(key));
    const mappings = source.mappings.filter((mapping) => key(mapping.component) === key(row.name) && productLineNames(mapping.bundles).some((bundle) => bundles.has(key(bundle))));
    for (const mapping of mappings) {
      for (const name of productLineNames(mapping.cfs)) {
        const matches = items.filter((item) => item.layer === "service" && [item.name, ...item.aliases].some((value) => key(value) === key(name)));
        if (matches.length === 1) for (const service of matches) connected(graph, service.id).forEach((id) => keep.add(id));
      }
      const domains = new Set(productLineNames(mapping.domains).map(key));
      for (const attribute of attributes) {
        if (attribute.name === "CFS Group Name" && attribute.value && domains.has(key(attribute.value))) connected(graph, attribute.item_id).forEach((id) => keep.add(id));
      }
    }
  }
  return [...components, ...items.filter((item) => item.layer !== "product" && keep.has(item.id))];
}

export function addBundleComponent(ids: string[], id: string, eligible: Item[]): string[] {
  return eligible.some((item) => item.id === id) && !ids.includes(id) ? [...ids, id] : ids;
}

export function componentSourceRow(id: string) {
  return source.components.find((row) => row.id === id)?.sourceRow;
}
export type SavedBundle = { name: string; ids: string[]; savedAt: string };

/** Saves a bundle under a unique (case-insensitive) name; returns null when the name is empty or taken by another bundle. */
export function saveBundle(bundles: SavedBundle[], name: string, ids: string[], replacing: string | null = null, savedAt = new Date().toISOString()): SavedBundle[] | null {
  const clean = name.trim();
  if (!clean || !ids.length) return null;
  if (bundles.some((bundle) => key(bundle.name) === key(clean) && key(bundle.name) !== key(replacing ?? ""))) return null;
  const rest = bundles.filter((bundle) => key(bundle.name) !== key(replacing ?? ""));
  return [...rest, { name: clean, ids, savedAt }];
}
