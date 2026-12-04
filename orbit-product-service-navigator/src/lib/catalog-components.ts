import type { Attribute } from "./catalog";
import source from "./catalog-product-source.json";

export type CommercialComponent = { attribute: Attribute | null; name: string; cardinality: string | null; sourceRow: number };

export function commercialComponents(attributes: Attribute[], productId: string): CommercialComponent[] {
  const stored = attributes.flatMap((attribute) => {
    if (attribute.item_id !== productId || !attribute.value) return [];
    const match = /^Commercial component · row (\d+)$/.exec(attribute.name);
    if (!match) return [];
    const [name = "", cardinality] = attribute.value.split(/\s*\|\s*Cardinality:\s*/);
    return [{ attribute, name: name.trim(), cardinality: cardinality?.trim() || null, sourceRow: Number(match[1]) }];
  }).sort((a, b) => a.sourceRow - b.sourceRow);
  const names = new Set(stored.map((component) => component.name.toLowerCase().replace(/\s+/g, " ")));
  return [...stored, ...source.components.filter((component) => component.item_id === productId && !names.has(component.name.trim().toLowerCase().replace(/\s+/g, " "))).map((component) => ({ attribute: null, name: component.name, cardinality: component.cardinality, sourceRow: component.sourceRow }))];
}