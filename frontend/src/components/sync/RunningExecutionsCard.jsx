import { ChartCard } from "@/components/monitoring/ChartCard";
import { EmptyState } from "@/components/monitoring/StateBlocks";
import { SyncStatusBadge } from "@/components/sync/SyncStatusBadge";
import { SYNC_DIRECTION_LABEL } from "@/lib/monitoring/contracts";
import { customerName } from "@/lib/monitoring/lookup";
import { formatDuration, formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";

/** Executions currently in progress, including stuck batches. */
export function RunningExecutionsCard({ data, clinics, now, status = "ready", onSelect }) {
  const running = data.running;

  return (
    <ChartCard
      title="Running now"
      description={running.length === 0 ? "No execution in progress" : `${formatNumber(running.length)} in progress`}
      tooltip="Executions the Windows services have started but not completed. A run older than its expected duration is flagged as stuck."
      status={status}
      skeletonRows={3}
    >
      {running.length === 0 ? (
        <EmptyState title="Nothing running" description="No synchronization execution is currently in progress for this scope." />
      ) : (
        <ul className="divide-y divide-border/60">
          {running.map((execution) => (
            <li key={execution.id}>
              <button
                type="button"
                onClick={() => onSelect?.(execution)}
                className="flex w-full items-start justify-between gap-3 py-2 text-left transition-colors hover:bg-accent/40"
              >
                <span className="min-w-0">
                  <span className="block truncate text-[11.5px] text-foreground">
                    {customerName(clinics, execution.customerId)} · {SYNC_DIRECTION_LABEL[execution.direction] ?? execution.direction}
                  </span>
                  <span className="block truncate font-mono text-[10px] text-muted-foreground">
                    {execution.syncRunId ?? execution.id} · elapsed {formatDuration(now - execution.startedAt)}
                    {execution.stuck ? " · stuck" : ""}
                  </span>
                </span>
                <span className={cn("shrink-0", execution.stuck && "rounded border border-danger/30 bg-danger/10 px-1 text-[10px] text-danger")}>
                  {execution.stuck ? "Stuck" : <SyncStatusBadge status={execution.status} />}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </ChartCard>
  );
}