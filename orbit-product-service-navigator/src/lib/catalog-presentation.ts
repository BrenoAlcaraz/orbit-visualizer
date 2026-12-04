import type { Attribute, Item } from "./catalog";
import { resourceSummary } from "./catalog-resources";

// Presentation only: hidden detail records still participate in shared graph scope.
export function psrCatalog(items: Item[], attributes: Attribute[]): Item[] {
  return resourceSummary(items, attributes).filter((item) => item.layer !== "service" || item.kind !== "rfs");
}