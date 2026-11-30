import { statusLabel, type Status } from "@/lib/catalog";
import { cn } from "@/lib/utils";

export function StatusDot({ status, className }: { status: Status; className?: string }) {
  return (
    <span
      title={statusLabel(status)}
      className={cn("inline-block size-2.5 shrink-0 rounded-full ring-1 ring-foreground/10", className)}
      style={{ background: `var(--status-${status})` }}
    />
  );
}

export function StatusBadge({ status }: { status: Status }) {
  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-semibold"
      style={{ background: `color-mix(in oklab, var(--status-${status}) 45%, transparent)` }}
    >
      <StatusDot status={status} />
      {statusLabel(status)}
    </span>
  );
}
