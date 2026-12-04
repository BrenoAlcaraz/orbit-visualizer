import { descendants, type Attribute, type Graph, type Item } from "./catalog";

export function resourceSummary(items: Item[], attributes: Attribute[]): Item[] {
  const components = new Set(attributes.filter((a) => a.name === "Source sheet" && a.value === "Resources-to-Components").map((a) => a.item_id));
  return items.filter((item) => item.layer !== "resource" || !components.has(item.id));
}

// Explicit resource associations take precedence over broad service-domain membership.
export function preciseProductResources(items: Item[], graph: Graph, ids: string[], attributes: Attribute[]): Set<string> | null {
  const mapped = new Set(attributes.filter((a) => a.name === "Source resource mapping" && a.value === "Resource Catalog · Associated Products").map((a) => a.item_id));
  const products = items.filter((item) => item.layer === "product" && ids.includes(item.id));
  if (!products.length || !products.every((item) => mapped.has(item.id))) return null;
  const resources = new Set(items.filter((item) => item.layer === "resource").map((item) => item.id));
  const keep = new Set<string>();
  for (const product of products) {
    for (const id of graph.children.get(product.id) ?? []) {
      if (!resources.has(id)) continue;
      keep.add(id);
      for (const child of descendants(graph, id)) if (resources.has(child)) keep.add(child);
    }
  }
  return keep;
}