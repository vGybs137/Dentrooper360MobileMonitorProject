import { ChartCard } from "@/components/monitoring/ChartCard";
import { EmptyState } from "@/components/monitoring/StateBlocks";
import { SeverityBadge } from "@/components/monitoring/SeverityBadge";
import { formatClock, formatNumber } from "@/lib/format";

/** Events that share a correlation ID, grouped so one incident reads as one story. */
export function CorrelationGroupsCard({ correlations, onSelect, status = "ready" }) {
  return (
    <ChartCard
      title="Correlated event groups"
      description={`${correlations.length} correlation IDs with more than one event`}
      tooltip="Events that share a correlation ID belong to the same operation. Grouping them makes a failed run read as one chain instead of several unrelated rows."
      status={status}
      skeletonRows={4}
    >
      {correlations.length === 0 ? (
        <EmptyState title="No correlated groups" description="No two buffered events currently share a correlation ID." />
      ) : (
        <ul className="divide-y divide-border/60">
          {correlations.map((group) => (
            <li key={group.id} className="py-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="min-w-0 font-mono text-[10.5px] text-muted-foreground">{group.id}</span>
                <span className="tnum shrink-0 text-[10.5px] text-muted-foreground">
                  {formatNumber(group.count)} events · {formatClock(group.latestAt)}
                </span>
              </div>
              <div className="mt-1 flex flex-wrap gap-1">
                {group.events.slice(0, 3).map((event) => (
                  <button
                    key={event.id}
                    type="button"
                    onClick={() => onSelect?.(event)}
                    className="inline-flex max-w-full items-center gap-1 rounded border border-border/60 px-1.5 py-0.5 text-left text-[10.5px] text-foreground transition-colors hover:bg-accent/50"
                  >
                    <SeverityBadge severity={event.severity} className="shrink-0" />
                    <span className="truncate">{event.message}</span>
                  </button>
                ))}
              </div>
            </li>
          ))}
        </ul>
      )}
    </ChartCard>
  );
}