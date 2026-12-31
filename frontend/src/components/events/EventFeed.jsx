import { useEffect, useRef } from "react";
import { ChartCard } from "@/components/monitoring/ChartCard";
import { EmptyState } from "@/components/monitoring/StateBlocks";
import { SeverityBadge, SeverityDot } from "@/components/monitoring/SeverityBadge";
import { COMPONENT_LABEL } from "@/lib/monitoring/contracts";
import { customerName } from "@/lib/monitoring/lookup";
import { formatClock } from "@/lib/format";
import { cn } from "@/lib/utils";

/**
 * Bounded live feed. Renders one page of the filtered buffer and auto-scrolls
 * to the newest row when following is enabled.
 */
export function EventFeed({ data, clinics, follow, onSelect, status = "ready", maxHeight = 560 }) {
  const scrollRef = useRef(null);

  useEffect(() => {
    if (follow && scrollRef.current) scrollRef.current.scrollTop = 0;
  }, [data.generatedAt, follow]);

  const events = data.events.items;

  return (
    <ChartCard
      title="Live event stream"
      description={`${data.total} matching · buffer of ${data.buffer} events`}
      tooltip="Events from authentication, the backend API, the synchronization engine, Windows services, the mobile application and databases. Rendered from a bounded buffer."
      status={status}
      skeletonRows={6}
      bodyClassName="px-0 py-0"
    >
      {events.length === 0 ? (
        <EmptyState title="No matching events" description="No event matches the current filters. Clear a filter or wait for the next tick." className="py-12" />
      ) : (
        <div ref={scrollRef} className="overflow-y-auto" style={{ maxHeight }}>
          <ul className="divide-y divide-border/60">
            {events.map((event) => (
              <li key={event.id}>
                <button
                  type="button"
                  onClick={() => onSelect?.(event)}
                  className={cn(
                    "flex w-full items-start gap-2.5 px-4 py-2 text-left transition-colors hover:bg-accent/40 focus-visible:bg-accent/50 focus-visible:outline-none",
                  )}
                >
                  <span className="tnum shrink-0 pt-0.5 font-mono text-[10.5px] text-muted-foreground">{formatClock(event.timestamp)}</span>
                  <SeverityDot severity={event.severity} className="mt-1.5" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[11.5px] leading-snug text-foreground">{event.message}</span>
                    <span className="block truncate text-[10.5px] text-muted-foreground">
                      {COMPONENT_LABEL[event.component] ?? event.component} · {event.eventType}
                      {event.customerId ? ` · ${customerName(clinics, event.customerId)}` : ""}
                      {event.errorCode ? ` · ${event.errorCode}` : ""}
                    </span>
                  </span>
                  <span className="hidden shrink-0 items-center gap-1 sm:flex">
                    <SeverityBadge severity={event.severity} />
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </ChartCard>
  );
}