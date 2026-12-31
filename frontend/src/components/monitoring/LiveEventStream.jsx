import { useMemo } from "react";
import { SeverityDot } from "@/components/monitoring/SeverityBadge";
import { EmptyState } from "@/components/monitoring/StateBlocks";
import { COMPONENT_LABEL } from "@/lib/monitoring/contracts";
import { formatClock } from "@/lib/format";
import { cn } from "@/lib/utils";

/**
 * Bounded live event feed. Renders at most `limit` rows from the newest end of
 * the buffer, so a high-volume stream never grows the DOM.
 */
export function LiveEventStream({ events, limit = 40, onSelect, maxHeight = 300, emptyTitle = "Waiting for events", className }) {
  const visible = useMemo(() => events.slice(0, limit), [events, limit]);

  if (visible.length === 0) {
    return <EmptyState title={emptyTitle} description="The simulation is paused or no events matched the current filters." />;
  }

  return (
    <div className={cn("overflow-y-auto", className)} style={{ maxHeight }}>
      <ul className="divide-y divide-border/60">
        {visible.map((event) => (
          <li key={event.id}>
            <button
              type="button"
              onClick={onSelect ? () => onSelect(event) : undefined}
              className={cn(
                "flex w-full items-start gap-2.5 px-0.5 py-1.5 text-left transition-colors",
                onSelect && "hover:bg-accent/40 focus-visible:bg-accent/50 focus-visible:outline-none",
              )}
            >
              <span className="tnum shrink-0 pt-px font-mono text-[10.5px] text-muted-foreground">{formatClock(event.timestamp)}</span>
              <SeverityDot severity={event.severity} className="mt-1.5" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[11.5px] leading-snug text-foreground">{event.message}</span>
                <span className="block truncate text-[10.5px] text-muted-foreground">
                  {COMPONENT_LABEL[event.component] ?? event.component}
                  {event.errorCode ? ` · ${event.errorCode}` : ""}
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}