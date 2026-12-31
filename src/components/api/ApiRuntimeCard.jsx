import { ChartCard } from "@/components/monitoring/ChartCard";
import { DetailRow } from "@/components/monitoring/DetailPanel";
import { StatusBadge } from "@/components/monitoring/StatusBadge";
import { UnavailableState } from "@/components/monitoring/StateBlocks";
import { HEALTH } from "@/lib/monitoring/contracts";
import { formatDuration, formatNumber, formatPercent } from "@/lib/format";

/**
 * Backend runtime.
 *
 * CPU, memory, heap, GC and thread-pool figures need new instrumentation, so
 * they are labelled as such instead of being presented as production data.
 */
export function ApiRuntimeCard({ data, status = "ready" }) {
  const runtime = data.backend.runtime;
  const unavailable = !data.backend.available;

  return (
    <ChartCard
      title="Runtime"
      description="Process-level metrics · simulated extension"
      tooltip="CPU, memory, managed heap, GC pause, thread-pool utilisation, active requests and restart history require new production instrumentation."
      status={status}
      skeletonRows={5}
    >
      {unavailable ? (
        <UnavailableState message="The backend process is not answering, so runtime metrics are unavailable." />
      ) : (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2">
            {[
              { label: "CPU", value: formatPercent(runtime.cpuPct, 0), state: runtime.cpuPct > 85 ? HEALTH.UNHEALTHY : runtime.cpuPct > 70 ? HEALTH.DEGRADED : HEALTH.HEALTHY },
              { label: "Thread pool", value: formatPercent(runtime.threadPoolPct, 0), state: runtime.threadPoolPct > 90 ? HEALTH.UNHEALTHY : runtime.threadPoolPct > 70 ? HEALTH.DEGRADED : HEALTH.HEALTHY },
              { label: "Memory", value: `${formatNumber(runtime.memoryMb)} MB`, state: runtime.memoryMb > 1_600 ? HEALTH.DEGRADED : HEALTH.HEALTHY },
              { label: "Managed heap", value: `${formatNumber(runtime.heapMb)} MB`, state: runtime.heapMb > 1_200 ? HEALTH.DEGRADED : HEALTH.HEALTHY },
              { label: "GC pause", value: `${formatNumber(runtime.gcPauseMs)} ms`, state: runtime.gcPauseMs > 20 ? HEALTH.DEGRADED : HEALTH.HEALTHY },
              { label: "Active requests", value: formatNumber(runtime.activeRequests), state: runtime.activeRequests > 140 ? HEALTH.DEGRADED : HEALTH.HEALTHY },
            ].map((metric) => (
              <div key={metric.label} className="rounded border border-border bg-muted/30 px-2 py-1.5">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[10.5px] uppercase tracking-[0.04em] text-muted-foreground">{metric.label}</span>
                  <StatusBadge state={metric.state} label=" " showDot />
                </div>
                <div className="tnum mt-0.5 text-[13px] font-medium text-foreground">{metric.value}</div>
              </div>
            ))}
          </div>

          <dl className="border-t border-border pt-2">
            <DetailRow label="Version">{data.backend.version}</DetailRow>
            <DetailRow label="Uptime">{formatDuration(data.backend.uptimeMs)}</DetailRow>
            <DetailRow label="Instances">{data.backend.instances.map((instance) => instance.name).join(", ")}</DetailRow>
            <DetailRow label="Restarts">{runtime.restarts.length} recorded</DetailRow>
            <DetailRow label="Last restart">{runtime.restarts[0] ? `${runtime.restarts[0].reason}` : "—"}</DetailRow>
          </dl>

          <p className="text-[10.5px] leading-relaxed text-muted-foreground">
            Runtime metrics are a simulated extension. Collecting them in production requires process-level instrumentation in the ASP.NET Core host.
          </p>
        </div>
      )}
    </ChartCard>
  );
}