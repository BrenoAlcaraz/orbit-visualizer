import { connected, DOMAINS, inDomain, type Attribute, type Graph, type Item } from "./catalog";
import productSource from "./catalog-product-source.json";
import { preciseProductResources } from "./catalog-resources";

export type CatalogSelection = { key: string; label: string; ids: string[]; domain?: string | undefined };

export function catalogItemSelection(item: Item): CatalogSelection {
  return { key: `item:${item.id}`, label: item.name, ids: [item.id] };
}

export function psrShowsItems(selection: CatalogSelection | null, itemId: string | null = null): boolean {
  if (itemId) return true;
  if (!selection) return false;
  // Section keys have two segments; group and individual-item keys drill deeper.
  return selection.key.startsWith("item:") || selection.key.split(":").length > 2;
}

export function productSelectionDomain(items: Item[], current: string | null): string | null {
  const products = items.filter((item) => item.layer === "product");
  if (current && products.some((item) => inDomain(item, current))) return current;
  return DOMAINS.find((domain) => products.some((item) => inDomain(item, domain.key)))?.key ?? null;
}

export function catalogSearchMatches(items: Item[], attributes: Attribute[], search: string): Set<string> | null {
  const query = search.trim().toLowerCase();
  if (!query) return null;
  const byId = new Map(items.map((item) => [item.id, item]));
  const sourceNames = new Map<string, string[]>();
  for (const attribute of attributes) {
    if (!/alias|equivalen|^Related Products$/i.test(attribute.name) || !attribute.value || attribute.value.trim().toLowerCase() === "n/a") continue;
    sourceNames.set(attribute.item_id, [...(sourceNames.get(attribute.item_id) ?? []), attribute.value]);
  }
  for (const alias of productSource.aliases) sourceNames.set(alias.item_id, [...(sourceNames.get(alias.item_id) ?? []), alias.value]);
  return new Set(items.filter((item) => [item.name, ...item.aliases, ...(sourceNames.get(item.id) ?? []), item.equivalent_of ? byId.get(item.equivalent_of)?.name ?? item.equivalent_of : ""].some((value) => value.toLowerCase().includes(query))).map((item) => item.id));
}

function suppliedScope(graph: Graph, ids: string[], attributes: Attribute[]): Set<string> {
  const keep = new Set(ids.flatMap((id) => [...connected(graph, id)]));
  const original = new Set(keep);
  const groups = new Map<string, Set<string>>();
  for (const attribute of attributes) {
    if (attribute.name === "Source service domains" && attribute.value) groups.set(attribute.item_id, new Set(attribute.value.split(/[;,\n]/).map((value) => value.trim().toLowerCase())));
  }
  const serviceGroups = attributes.filter((attribute) => attribute.name === "CFS Group Name" && attribute.value);
  for (const id of ids) {
    const domains = groups.get(id);
    if (domains) for (const service of serviceGroups) {
      if (domains.has(service.value?.trim().toLowerCase() ?? "")) connected(graph, service.item_id).forEach((related) => keep.add(related));
    }
    for (const service of serviceGroups.filter((attribute) => original.has(attribute.item_id))) {
      for (const [product, domains] of groups) if (domains.has(service.value?.trim().toLowerCase() ?? "")) keep.add(product);
    }
  }
  // Domain membership scopes the view, but never becomes an individual dependency edge.
  return keep;
}

export function itemsInSearch(items: Item[], graph: Graph, matches: Set<string> | null, attributes: Attribute[] = []): Item[] {
  if (!matches) return items;
  const keep = suppliedScope(graph, [...matches], attributes);
  const resources = preciseProductResources(items, graph, [...matches], attributes);
  return items.filter((item) => keep.has(item.id) && (item.layer !== "resource" || !resources || resources.has(item.id)));
}

export function selectCatalogGroup(current: CatalogSelection | null, next: CatalogSelection): CatalogSelection | null {
  return current?.key === next.key ? null : next;
}

export function itemsInSelection(items: Item[], graph: Graph, selection: CatalogSelection | null, attributes: Attribute[] = []): Item[] {
  if (!selection) return items;
  const keep = suppliedScope(graph, selection.ids, attributes);
  const resources = preciseProductResources(items, graph, selection.ids, attributes);
  return items.filter((item) => keep.has(item.id) && (item.layer !== "resource" || !resources || resources.has(item.id)));
}

export function itemsInDomain(items: Item[], graph: Graph, domain: string | null, attributes: Attribute[] = []): Item[] {
  if (!domain) return items;
  const label = DOMAINS.find((entry) => entry.key === domain)?.label.toLowerCase();
  // A supplied service-group label is view membership, not a dependency edge.
  const serviceIds = new Set(attributes.filter((attribute) => attribute.name === "CFS Group Name" && label && [label, `${label} services`].includes(attribute.value?.trim().toLowerCase() ?? "")).map((attribute) => attribute.item_id));
  const ids = items.filter((item) => inDomain(item, domain) || (item.layer === "service" && serviceIds.has(item.id))).map((item) => item.id);
  return itemsInSelection(items, graph, { key: domain, label: domain, ids }, attributes).filter((item) => item.layer !== "product" || inDomain(item, domain));
}

export function catalogScope(items: Item[], graph: Graph, domain: string | null, selection: CatalogSelection | null, matches: Set<string> | null, attributes: Attribute[] = []): Item[] {
  // Resolve a precise tile/item from the full catalog first: its supplied
  // dependencies may live outside the product's market domain.
  const scope = selection ? itemsInSelection(items, graph, selection, attributes) : itemsInDomain(items, graph, domain, attributes);
  return itemsInSearch(scope, graph, matches, attributes);
}