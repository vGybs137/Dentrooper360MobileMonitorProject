import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMonitoring } from "@/context/MonitoringProvider";
import { useMonitoringQuery } from "@/hooks/useMonitoringQuery";
import { PageHeader } from "@/components/layout/PageHeader";
import { KpiGrid } from "@/components/overview/KpiGrid";
import { ChartCard } from "@/components/monitoring/ChartCard";
import { DistributionChart } from "@/components/monitoring/DistributionChart";
import { ErrorState, LoadingSkeleton, SimulatedBadge, StaleIndicator } from "@/components/monitoring/StateBlocks";
import { ClinicTable } from "@/components/clinics/ClinicTable";
import { DISPLAY_TIME_ZONE, formatClock, formatNumber } from "@/lib/format";

export const Route = createFileRoute("/_app/clinics/")({
  component: ClinicsPage,
  head: () => ({ meta: [{ title: "Clinics · Dentrooper 360" }] }),
});

const EMPTY_FILTERS = { health: null, license: null, region: null, search: "" };

function ClinicsPage() {
  const { provider } = useMonitoring();
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [sort, setSort] = useState({ key: "health", dir: "desc" });
  const [page, setPage] = useState(1);

  const { data, isLoading, isError, error, refetch } = useMonitoringQuery(
    ["clinics", filters, sort, page],
    ({ staleAfterMs }) => provider.getClinicsMonitor({ filters, sort, page, pageSize: 12, staleAfterMs }),
  );

  const updateFilters = (patch) => {
    setFilters((current) => ({ ...current, ...patch }));
    setPage(1);
  };

  if (isError) {
    return (
      <div className="rounded-md border border-border bg-card">
        <ErrorState message={error?.message ?? "The clinic inventory could not be loaded."} onRetry={refetch} />
      </div>
    );
  }

  if (!data) {
    return (
      <div className="space-y-3">
        <div className="rounded-md border border-border bg-card p-4">
          <LoadingSkeleton rows={2} />
        </div>
        <div className="grid grid-cols-2 gap-2.5 md:grid-cols-3 xl:grid-cols-5">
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
        title="Clinics"
        description="Every customer tenant with its operational health, synchronization freshness, queue depth, device estate and licensing."
        badges={
          <>
            <SimulatedBadge compact />
            {data.telemetry.paused ? (
              <span className="rounded border border-border bg-muted px-1.5 py-0.5 text-[10.5px] font-medium text-muted-foreground">Simulation paused</span>
            ) : null}
            {data.telemetry.stale ? <StaleIndicator label="Telemetry delayed" /> : null}
          </>
        }
        meta={
          <>
            {formatNumber(data.all.length)} clinics · updated {formatClock(data.telemetry.lastTelemetryAt)} {DISPLAY_TIME_ZONE} · clinic health rolls up
            service reachability, Core connectivity, synchronization freshness, backlog, licensing and security activity
          </>
        }
      />

      <KpiGrid kpis={data.kpis} />

      <div className="grid gap-2.5 xl:grid-cols-2">
        <ChartCard
          title="Operational health"
          description="Clinics grouped by their worst signal"
          tooltip="A clinic takes the worst state across all of its monitored signals. Unknown means telemetry is missing or stale and is never counted as healthy."
          status={status}
          skeletonRows={4}
        >
          <DistributionChart data={data.charts.health} height={190} valueLabel="clinics" />
        </ChartCard>

        <ChartCard
          title="Pending records by clinic"
          description="Both outboxes combined"
          tooltip="Pending synchronization records per clinic. A growing bar means the installation is not draining its queue."
          status={status}
          skeletonRows={4}
        >
          <DistributionChart data={data.charts.pending} variant="bars" height={190} valueLabel="records" emptyTitle="No backlog" />
        </ChartCard>
      </div>

      <ClinicTable
        data={data}
        filters={filters}
        onFilterChange={updateFilters}
        sort={sort}
        onSortChange={(next) => {
          setSort(next);
          setPage(1);
        }}
        page={page}
        onPageChange={setPage}
        status={status}
      />
    </div>
  );
}