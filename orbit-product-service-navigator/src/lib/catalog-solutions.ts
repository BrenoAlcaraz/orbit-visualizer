import { connected, type Attribute, type Graph, type Item } from "./catalog";

export function designedSolutionIds(attributes: Attribute[]): Set<string> {
  return new Set(attributes.filter((attribute) => attribute.name === "Catalog Type" && attribute.value?.trim().toLowerCase() === "designed solution").map((attribute) => attribute.item_id));
}

export function standardCatalog(items: Item[], attributes: Attribute[]): Item[] {
  const solutions = designedSolutionIds(attributes);
  return items.filter((item) => item.layer !== "product" || !solutions.has(item.id));
}

export function solutionProducts(items: Item[], attributes: Attribute[], graph: Graph, selectedProducts: string[] | null): Item[] {
  const solutions = designedSolutionIds(attributes);
  const rows = items.filter((item) => item.layer === "product" && solutions.has(item.id));
  if (!selectedProducts) return rows;
  const standard = standardCatalog(items, attributes).filter((item) => item.layer === "product");
  const selected = new Set(selectedProducts);
  const names = new Map<string, Set<string>>();
  const addName = (value: string, id: string) => {
    const key = value.trim().toLowerCase();
    if (key) names.set(key, new Set([...(names.get(key) ?? []), id]));
  };
  for (const item of standard) [item.id, item.name, ...item.aliases].forEach((name) => addName(name, item.id));
  for (const attribute of attributes) {
    if (/alias|equivalen|^Product internal name$|^Product.*marketing name$/i.test(attribute.name) && attribute.value && standard.some((item) => item.id === attribute.item_id)) addName(attribute.value, attribute.item_id);
  }
  return rows.filter((solution) => {
    if ([...connected(graph, solution.id)].some((id) => selected.has(id))) return true;
    return attributes.filter((attribute) => attribute.item_id === solution.id && attribute.name === "Related Products").some((attribute) => (attribute.value ?? "").split(/[;,\n]+/).some((value) => {
      const ids = names.get(value.trim().toLowerCase());
      // Exact unique source matches only; never fuzzy-correct absent/typo names.
      return ids?.size === 1 && [...ids].some((id) => selected.has(id));
    }));
  });
}