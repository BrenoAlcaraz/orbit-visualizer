import { DOMAINS, KIND_LABEL, inDomain, type Attribute, type Item, type Layer } from "./catalog";

export type CatalogGroup = { key: string; label: string; items: Item[]; missing: boolean };
export type CatalogSection = { key: string; label: string; groups: CatalogGroup[] };

export function catalogSectionCounts(section: CatalogSection) {
  return {
    products: new Set(section.groups.flatMap((group) => group.items.map((item) => item.id))).size,
    productLines: section.groups.filter((group) => !group.missing).length,
  };
}

export function productLineNames(value: string | null | undefined): string[] {
  const names = new Map<string, string>();
  for (const name of (value ?? "").split(/[,;\n]+/).map((part) => part.trim()).filter(Boolean)) {
    if (!names.has(name.toLowerCase())) names.set(name.toLowerCase(), name);
  }
  return [...names.values()];
}

// Source rule: Maritime products also listed under Fixed Data count as Offshore there.
const DOMAIN_LINE_ALIASES: Record<string, Record<string, string>> = { fixed_data: { maritime: "Offshore" } };
export function domainLineNames(value: string | null | undefined, domain: string | null): string[] {
  const alias = domain ? DOMAIN_LINE_ALIASES[domain] ?? {} : {};
  return productLineNames(productLineNames(value).map((n) => alias[n.toLowerCase()] ?? n).join(","));
}

export function productsInLine(items: Item[], attributes: Attribute[], domain: string | null, line: string | null) {
  const ids = line === null ? null : new Set(attributes.filter((a) => a.name === "Product Line" && domainLineNames(a.value, domain).some((name) => name.toLowerCase() === line.toLowerCase())).map((a) => a.item_id));
  return items.filter((i) => i.layer === "product" && (!domain || inDomain(i, domain)) && (!ids || ids.has(i.id)));
}

export function catalogSections(layer: Layer, items: Item[], attributes: Attribute[], domain: string | null = null): CatalogSection[] {
  const field = layer === "product" ? "Product Line" : "CFS Group Name";
  const labels = new Map(attributes.filter((a) => a.name === field && a.value?.trim()).map((a) => [a.item_id, a.value?.trim() ?? ""]));
  const groupItems = (rows: Item[], resource = false, domain: string | null = null): CatalogGroup[] => {
    const groups = new Map<string, CatalogGroup>();
    for (const item of rows) {
      const value = resource ? item.domain.trim() : labels.get(item.id);
      const values = layer === "product" ? domainLineNames(value, domain) : value ? [value] : [];
      for (const value of values.length ? values : [""]) {
      const missing = !value || (resource && value.toLowerCase() === "shared");
      const label = missing ? `${layer === "product" ? "Product line" : layer === "service" ? "Service group" : "Resource domain"} not provided` : (value ?? "");
      const key = label.toLowerCase();
      const group = groups.get(key) ?? { key, label: resource && !missing ? label.replace(/\b\w/g, (c) => c.toUpperCase()) : label, items: [], missing };
      group.items.push(item);
      groups.set(key, group);
      }
    }
    return [...groups.values()].sort((a, b) => Number(a.missing) - Number(b.missing) || a.label.localeCompare(b.label));
  };
  const rows = items.filter((i) => i.layer === layer);
  if (layer === "product") {
    const sections: CatalogSection[] = DOMAINS.filter((d) => !domain || d.key === domain).map((d) => ({ key: d.key, label: d.label, groups: groupItems(rows.filter((i) => inDomain(i, d.key)), false, d.key) }));
    const unassigned = rows.filter((i) => !DOMAINS.some((d) => inDomain(i, d.key)));
    if (!domain && unassigned.length) sections.push({ key: "unassigned", label: "Domain not provided", groups: groupItems(unassigned) });
    return sections.filter((s) => s.groups.length);
  }
  return [{ key: layer, label: layer === "service" ? "Service types by domain" : "Resource types by domain", groups: groupItems(rows, layer === "resource") }];
}

// Individual All-domains pages use source domain groups as parent tiles.
export function catalogPageSections(layer: Layer, items: Item[], attributes: Attribute[], domain: string | null = null): CatalogSection[] {
  if (layer === "product") return catalogSections(layer, items, attributes, domain);
  const domains = catalogSections(layer, items, attributes).flatMap((section) => section.groups);
  return domains.map((domain) => {
    const categories = new Map<string, CatalogGroup>();
    for (const item of domain.items) {
      const key = item.kind?.trim().toLowerCase() || "unassigned";
      const missing = !KIND_LABEL[key];
      const label = key === "function" ? "Functions" : KIND_LABEL[key] ?? "Category not provided";
      const group = categories.get(key) ?? { key, label, items: [], missing };
      group.items.push(item);
      categories.set(key, group);
    }
    return { key: domain.key, label: domain.label, groups: [...categories.values()].sort((a, b) => Number(a.missing) - Number(b.missing) || a.label.localeCompare(b.label)) };
  });
}