import { STATUSES, type Attribute, type Item, type Layer } from "./catalog";
import { psrShowsItems, type CatalogSelection } from "./catalog-selection";

export function leadershipDepth(selection: CatalogSelection | null, layer?: Layer): "groups" | "items" | "attributes" {
  const expanded = psrShowsItems(selection);
  return layer ? expanded ? "attributes" : "items" : expanded ? "items" : "groups";
}

export function leadershipAttributes(attributes: Attribute[], itemId: string) {
  return attributes.filter((attribute) => attribute.item_id === itemId);
}

export function leadershipMetrics(items: Item[], layer?: Layer) {
  const rows = layer ? items.filter((item) => item.layer === layer) : items;
  const live = rows.filter((item) => item.status === "implemented" || item.status === "operational").length;
  return {
    items: rows,
    total: rows.length,
    livePercent: rows.length ? Math.round((live / rows.length) * 100) : 0,
    missingOwner: rows.filter((item) => !item.owner).length,
    blockers: rows.filter((item) => !item.owner || item.status === "simulated"),
    maturity: STATUSES.map((status) => ({ ...status, count: rows.filter((item) => item.status === status.key).length })),
  };
}