import { cn } from "@/lib/utils";
import { SYNC_STATUS, SYNC_STATUS_LABEL } from "@/lib/monitoring/contracts";

const STATUS_STYLES = {
  [SYNC_STATUS.SUCCESS]: "border-success/30 bg-success/10 text-success",
  [SYNC_STATUS.PARTIAL]: "border-warning/30 bg-warning/10 text-warning",
  [SYNC_STATUS.FAILED]: "border-danger/30 bg-danger/10 text-danger",
  [SYNC_STATUS.RUNNING]: "border-info/30 bg-info/10 text-info",
};

export function SyncStatusBadge({ status, className }) {
  const running = status === SYNC_STATUS.RUNNING;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10.5px] font-medium",
        STATUS_STYLES[status] ?? STATUS_STYLES[SYNC_STATUS.PARTIAL],
        className,
      )}
    >
      {running ? <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-info" aria-hidden="true" /> : null}
      {SYNC_STATUS_LABEL[status] ?? status}
    </span>
  );
}