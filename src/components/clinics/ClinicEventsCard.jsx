import { Link } from "@tanstack/react-router";
import { ArrowUpRight } from "lucide-react";
import { ChartCard } from "@/components/monitoring/ChartCard";
import { EmptyState } from "@/components/monitoring/StateBlocks";
import { SeverityBadge, SeverityDot } from "@/components/monitoring/SeverityBadge";
import { COMPONENT_LABEL } from "@/lib/monitoring/contracts";
import { formatClock } from "@/lib/format";

/** Recent events scoped to this clinic. */
export function ClinicEventsCard({ detail, status = "ready" }) {
  return (
    <ChartCard
      title="Recent events"
      description={`${detail.events.length} events in range`}
      tooltip="Monitoring events attributed to this clinic across every component. Select an event in the Live Events module for the full record."
      status={status}
      skeletonRows={5}
      actions={
        <Link to="/monitoring/live-events" search={{ clinic: detail.clinic.id }} className="inline-flex items-center gap-1 text-[11px] font-medium text-primary hover:underline">
          Module <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
        </Link>
      }
    >
      {detail.events.length === 0 ? (
        <EmptyState title="No events" description="No monitoring event was recorded for this clinic in the selected range." />
      ) : (
        <ul className="max-h-[320px] divide-y divide-border/60 overflow-y-auto">
          {detail.events.slice(0, 20).map((event) => (
            <li key={event.id} className="flex items-start gap-2 py-1.5">
              <span className="tnum shrink-0 pt-px font-mono text-[10.5px] text-muted-foreground">{formatClock(event.timestamp)}</span>
              <SeverityDot severity={event.severity} className="mt-1.5" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[11.5px] text-foreground">{event.message}</span>
                <span className="block truncate text-[10px] text-muted-foreground">
                  {COMPONENT_LABEL[event.component] ?? event.component} · {event.eventType}
                  {event.errorCode ? ` · ${event.errorCode}` : ""}
                </span>
              </span>
              <SeverityBadge severity={event.severity} className="shrink-0" />
            </li>
          ))}
        </ul>
      )}
    </ChartCard>
  );
}