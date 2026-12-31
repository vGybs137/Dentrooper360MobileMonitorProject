import { ChartCard } from "@/components/monitoring/ChartCard";
import { LiveEventStream } from "@/components/monitoring/LiveEventStream";
import { EmptyState } from "@/components/monitoring/StateBlocks";
import { customerName } from "@/lib/monitoring/lookup";
import { formatAge } from "@/lib/format";

export function OperationsSection({ activity, clinics, now, onSelectEvent, onSelectService, status = "ready" }) {
  const unreachable = activity.unreachableServices ?? [];

  return (
    <div className="grid gap-2.5 xl:grid-cols-3">
      <ChartCard
        title="Unreachable Windows services"
        description="Services that stopped heartbeating"
        tooltip="Customer-installed Windows synchronization services with no heartbeat inside the expected interval."
        status={status}
        skeletonRows={3}
      >
        {unreachable.length === 0 ? (
          <EmptyState title="All services reachable" description="Every installed service is heartbeating inside its interval." />
        ) : (
          <ul className="divide-y divide-border/60">
            {unreachable.slice(0, 6).map((service) => (
              <li key={service.id}>
                <button
                  type="button"
                  onClick={() => onSelectService?.(service)}
                  className="flex w-full flex-col gap-0.5 py-2 text-left transition-colors hover:bg-accent/40 focus-visible:bg-accent/50 focus-visible:outline-none"
                >
                  <span className="flex items-center justify-between gap-2">
                    <span className="truncate font-mono text-[11.5px] text-foreground">{service.hostname}</span>
                    <span className="shrink-0 text-[10.5px] text-muted-foreground">
                      {service.lastHeartbeatAt ? formatAge(now - service.lastHeartbeatAt) : "never"}
                    </span>
                  </span>
                  <span className="truncate text-[10.5px] text-muted-foreground">
                    {customerName(clinics, service.customerId)} · {service.reason ?? "No heartbeat"}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </ChartCard>

      <ChartCard
        title="Recent system events"
        description="Lifecycle and heartbeat events"
        tooltip="Operational events such as service start/stop, queue thresholds and maintenance windows."
        status={status}
        skeletonRows={4}
      >
        <LiveEventStream events={activity.systemEvents ?? []} onSelect={onSelectEvent} limit={12} maxHeight={244} />
      </ChartCard>

      <ChartCard
        title="Live event feed"
        description="Streaming as the simulation advances"
        tooltip="Newest monitoring events across all components. The buffer is bounded so the feed stays responsive under load."
        status={status}
        skeletonRows={4}
        actions={
          <span className="inline-flex items-center gap-1 text-[10.5px] font-medium text-muted-foreground">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-success" aria-hidden="true" />
            live
          </span>
        }
      >
        <LiveEventStream events={activity.liveEvents ?? []} onSelect={onSelectEvent} limit={14} maxHeight={244} />
      </ChartCard>
    </div>
  );
}