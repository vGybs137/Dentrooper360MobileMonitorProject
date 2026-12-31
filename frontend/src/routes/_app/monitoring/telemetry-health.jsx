import { createFileRoute } from "@tanstack/react-router";
import { useMonitoring } from "@/context/MonitoringProvider";
import { useMonitoringQuery } from "@/hooks/useMonitoringQuery";
import { PageHeader } from "@/components/layout/PageHeader";
import { ChartCard } from "@/components/monitoring/ChartCard";
import { StatusBadge } from "@/components/monitoring/StatusBadge";
import { ErrorState, LoadingSkeleton, SimulatedBadge, StaleIndicator } from "@/components/monitoring/StateBlocks";
import { KpiGrid } from "@/components/overview/KpiGrid";
import { TelemetryCharts } from "@/components/telemetry/TelemetryCharts";
import { SourceHealthTable } from "@/components/telemetry/SourceHealthTable";
import { DISPLAY_TIME_ZONE, formatClock, formatNumber } from "@/lib/format";

export const Route = createFileRoute("/_app/monitoring/telemetry-health")({
  component: TelemetryHealthPage,
  head: () => ({ meta: [{ title: "Telemetry health · Dentrooper 360" }] }),
});

const STATE_TO_HEALTH = { healthy: "healthy", degraded: "degraded", unavailable: "unreachable" };

function TelemetryHealthPage() {
  const { provider } = useMonitoring();
  const { data, isLoading, isError, error, refetch } = useMonitoringQuery(["telemetry-health"], ({ staleAfterMs }) => provider.getTelemetryHealth({ staleAfterMs }));

  if (isError) {
    return (
      <div className="rounded-md border border-border bg-card">
        <ErrorState message={error?.message ?? "Telemetry health could not be loaded."} onRetry={refetch} />
      </div>
    );
  }

  if (!data) {
    return (
      <div className="space-y-3">
        <div className="rounded-md border border-border bg-card p-4">
          <LoadingSkeleton rows={2} />
        </div>
        <div className="grid grid-cols-2 gap-2.5 md:grid-cols-3 xl:grid-cols-6">
          {Array.from({ length: 6 }).map((_, index) => (
            <div key={index} className="rounded-md border border-border bg-card p-3.5">
              <LoadingSkeleton rows={2} />
            </div>
          ))}
        </div>
      </div>
    );
  }

  const status = isLoading ? "loading" : "ready";

  return (
    <div className="space-y-3">
      <PageHeader
        title="Telemetry health"
        description="The monitoring platform's own collection path: ingestion, delivery, backlog, coverage and sampling. Kept strictly separate from the health of the systems it observes."
        badges={
          <>
            <SimulatedBadge compact />
            <StatusBadge state={STATE_TO_HEALTH[data.state] ?? "unknown"} label={data.state === "unavailable" ? "Ingestion unavailable" : data.state === "degraded" ? "Ingestion degraded" : "Ingestion healthy"} />
            {data.telemetry.stale ? <StaleIndicator label="Snapshot delayed" /> : null}
          </>
        }
        meta={
          <>
            {formatNumber(data.sources.length)} sources · {formatNumber(data.summary.silentSources)} silent · updated {formatClock(data.telemetry.lastTelemetryAt)} {DISPLAY_TIME_ZONE} ·
            all pipeline metrics are proposed future instrumentation
          </>
        }
      />

      <div className={`rounded-md border p-3 text-[11.5px] leading-relaxed ${data.unavailable ? "border-danger/30 bg-danger/10 text-danger" : "border-border bg-card text-muted-foreground"}`}>
        {data.caveat}
      </div>

      <KpiGrid kpis={data.kpis} />

      <TelemetryCharts data={data} status={status} />

      <SourceHealthTable data={data} status={status} />

      <div className="grid gap-2.5 xl:grid-cols-2">
        <ChartCard title="Detected ingestion issues" description="Duplicates, delays, out-of-order delivery, schema versions and outages" status={status} emptyTitle="No ingestion issues">
          {data.issues.length === 0 ? (
            <p className="text-[11px] text-muted-foreground">The pipeline is accepting and delivering events without an active issue.</p>
          ) : (
            <div className="space-y-1.5">
              {data.issues.map((issue) => (
                <div key={issue.key} className="flex items-center justify-between rounded border border-warning/30 bg-warning/10 px-2 py-1.5 text-[11.5px] text-warning">
                  <span>{issue.label}</span>
                  <span className="font-mono text-[10px]">{issue.key}</span>
                </div>
              ))}
            </div>
          )}
          <p className="mt-2 text-[10.5px] leading-relaxed text-muted-foreground">
            Events carry an event timestamp, a received timestamp and a processing timestamp. A delay is the gap between the event's own clock and receipt, so a
            source clock discrepancy is reported as such rather than as a stalled component.
          </p>
        </ChartCard>

        <ChartCard
          title="Monitored systems"
          description="Silent components, reported separately from pipeline health"
          status={status}
          emptyTitle="No monitored signals"
          footer="A missing Windows service heartbeat may be a service outage, a network disruption or an ingestion failure. This console never classifies the component as stopped on its own."
        >
          <div className="grid grid-cols-2 gap-2 text-[11.5px]">
            <div className="rounded border border-border/70 p-2.5">
              <p className="text-[10.5px] uppercase tracking-[0.06em] text-muted-foreground">Services without heartbeat</p>
              <p className="tnum mt-0.5 text-foreground">{formatNumber(data.monitoredSilent.services)}</p>
            </div>
            <div className="rounded border border-border/70 p-2.5">
              <p className="text-[10.5px] uppercase tracking-[0.06em] text-muted-foreground">Devices not reporting</p>
              <p className="tnum mt-0.5 text-foreground">{formatNumber(data.monitoredSilent.devices)}</p>
            </div>
            <div className="rounded border border-border/70 p-2.5">
              <p className="text-[10.5px] uppercase tracking-[0.06em] text-muted-foreground">Components marked stopped</p>
              <p className="mt-0.5 text-foreground">{data.componentsMarkedStopped ? "Yes" : "No"}</p>
            </div>
            <div className="rounded border border-border/70 p-2.5">
              <p className="text-[10.5px] uppercase tracking-[0.06em] text-muted-foreground">Sampling</p>
              <p className="tnum mt-0.5 text-foreground">{data.summary.sampling === null ? "Unknown" : `${Math.round(data.summary.sampling)}%`}</p>
            </div>
          </div>
        </ChartCard>
      </div>
    </div>
  );
}