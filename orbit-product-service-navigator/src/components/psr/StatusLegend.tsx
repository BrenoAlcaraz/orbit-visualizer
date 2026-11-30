import { STATUSES, type Item } from "@/lib/catalog";
import { StatusDot } from "./StatusBadge";

export function StatusLegend({ items }: { items: Item[] }) {
  return <div aria-label="Maturity legend" className="ml-auto flex flex-wrap items-center justify-end gap-x-3 gap-y-2">
    {STATUSES.map((status) => <span key={status.key} className="flex items-center gap-1.5 whitespace-nowrap text-xs" title={status.desc}>
      <StatusDot status={status.key} />
      {status.label} <span className="text-muted-foreground">({items.filter((item) => item.status === status.key).length})</span>
    </span>)}
  </div>;
}