import { AlertTriangle } from "lucide-react";
import { leadershipAttributes, leadershipMetrics } from "@/lib/catalog-metrics";
import type { Attribute, Item } from "@/lib/catalog";
import { Button } from "@/components/ui/button";
import { StatusBadge, StatusDot } from "./StatusBadge";

export function LeadershipMetrics({ items }: { items: Item[] }) {
  const metrics = leadershipMetrics(items);
  return <div className="space-y-2 px-3 py-2" aria-label="Maturity and blockers">
    <div className="flex h-2 overflow-hidden rounded-full bg-muted" role="img" aria-label={metrics.maturity.map((status) => `${status.label}: ${status.count}`).join(", ")}>
      {metrics.maturity.filter((status) => status.count).map((status) => <div key={status.key} style={{ width: `${status.count / metrics.total * 100}%`, background: `var(--status-${status.key})` }} />)}
    </div>
    <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs">
      {metrics.maturity.filter((status) => status.count).map((status) => <span key={status.key} className="flex items-center gap-1"><StatusDot status={status.key} />{status.label} <strong className="tabular-nums">{status.count}</strong></span>)}
    </div>
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
      <span className="flex items-center gap-1"><AlertTriangle className="size-3 text-impact" />Blockers <strong className="text-foreground tabular-nums">{metrics.blockers.length}</strong></span>
      <span>Missing owner <strong className="tabular-nums">{metrics.missingOwner}</strong></span>
      <span>Implemented or live <strong className="tabular-nums">{metrics.livePercent}%</strong></span>
    </div>
  </div>;
}

function blockerText(row: Pick<Item, "owner" | "status">) {
  return [!row.owner && "No owner", row.status === "simulated" && "Simulated only"].filter(Boolean).join(" · ") || "None";
}

export function LeadershipItemDetails({ item, attributes, showAttributes, onOpen }: { item: Item; attributes: Attribute[]; showAttributes?: boolean | undefined; onOpen: (id: string) => void }) {
  const rows = leadershipAttributes(attributes, item.id);
  return <div className="space-y-2 border-b px-2 pb-3 text-xs">
    <div className="flex flex-wrap items-center gap-2"><StatusBadge status={item.status} /><span className="break-words text-muted-foreground">Owner: {item.owner || "Not assigned"}</span></div>
    <p className={!item.owner || item.status === "simulated" ? "text-impact" : "text-muted-foreground"}>Blockers: {blockerText(item)}</p>
    <p className="break-words text-muted-foreground">Next action: {item.next_action || "Not provided"}</p>
    {showAttributes && <section aria-label={`Attribute maturity of ${item.name}`} className="space-y-2 border-l pl-3">
      <h4 className="font-semibold">Attributes ({rows.length})</h4>
      {rows.map((attribute) => <div key={attribute.id} className="space-y-1 border-t py-2">
        <Button variant="ghost" className="h-auto max-w-full justify-start whitespace-normal px-0 py-1 text-left text-xs font-semibold" onClick={() => onOpen(item.id)}>{attribute.name}{attribute.value ? `: ${attribute.value}` : ""}</Button>
        <div className="flex flex-wrap items-center gap-2"><StatusBadge status={attribute.status} /><span className="break-words text-muted-foreground">Owner: {attribute.owner || "Not assigned"}</span></div>
        <p className="text-muted-foreground">Blockers: {blockerText(attribute)}</p>
      </div>)}
      {!rows.length && <p className="text-mapping-foreground">Attributes not provided</p>}
    </section>}
  </div>;
}