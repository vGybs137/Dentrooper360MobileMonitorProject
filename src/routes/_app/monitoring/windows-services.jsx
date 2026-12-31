import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { DEFAULT_RANGE } from "@/lib/monitoring/contracts";
import { buildServiceDetail } from "@/lib/monitoring/views/services";
import { useMonitoring } from "@/context/MonitoringProvider";
import { useMonitoringQuery } from "@/hooks/useMonitoringQuery";
import { PageHeader } from "@/components/layout/PageHeader";
import { ClinicFilter } from "@/components/monitoring/ClinicFilter";
import { TimeRangeSelector } from "@/components/monitoring/TimeRangeSelector";
import { KpiGrid } from "@/components/overview/KpiGrid";
import { ErrorState, LoadingSkeleton, SimulatedBadge, StaleIndicator } from "@/components/monitoring/StateBlocks";
import { ServiceFleetCharts } from "@/components/services/ServiceFleetCharts";
import { ServiceTable } from "@/components/services/ServiceTable";
import { ServiceDetail } from "@/components/services/ServiceDetail";
import { DISPLAY_TIME_ZONE, formatClock, formatNumber } from "@/lib/format";

export const Route = createFileRoute("/_app/monitoring/windows-services")({
  validateSearch: (search) => ({ clinic: search.clinic ?? undefined }),
  component: WindowsServicesPage,
  head: () => ({ meta: [{ title: "Windows Services · Dentrooper 360" }] }),
});

const EMPTY_FILTERS = { state: null, license: null, connectivity: null, version: null, search: "" };

function WindowsServicesPage() {
  const { provider, snapshot } = useMonitoring();
  const search = Route.useSearch();
  const [rangeKey, setRangeKey] = useState(DEFAULT_RANGE);
  const [customerId, setCustomerId] = useState(search.clinic ?? null);
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [sort, setSort] = useState({ key: "hostname", dir: "asc" });
  const [page, setPage] = useState(1);
  const [selectedId, setSelectedId] = useState(null);

  const { data, isLoading, isError, error, refetch } = useMonitoringQuery(
    ["windows-services", rangeKey, customerId, filters, sort, page],
    ({ staleAfterMs }) => provider.getServicesMonitor({ rangeKey, customerId, filters, sort, page, pageSize: 12, staleAfterMs }),
  );

  const detail = useMemo(
    () => (selectedId ? buildServiceDetail(snapshot, selectedId, { rangeKey }) : null),
    [selectedId, snapshot, rangeKey],
  );

  const updateFilters = (patch) => {
    setFilters((current) => ({ ...current, ...patch }));
    setPage(1);
  };

  if (isError) {
    return (
      <div className="rounded-md border border-border bg-card">
        <ErrorState message={error?.message ?? "The service fleet could not be loaded."} onRetry={refetch} />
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
          {Array.from({ length: 8 }).map((_, index) => (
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
        title="Windows Services"
        description="Centralized view of every Dentrooper 360 synchronization service installed in customer infrastructure, including clinic coverage, connectivity, licensing and heartbeats."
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
            {data.scope.customerName ?? "All clinics"} · {formatNumber(data.services.total)} installations · updated{" "}
            {formatClock(data.telemetry.lastTelemetryAt)} {DISPLAY_TIME_ZONE} · resource usage, heartbeat history and restart history are simulated
            extensions
          </>
        }
        filters={
          <>
            <ClinicFilter value={customerId} onChange={setCustomerId} clinics={data.clinicsForFilter} />
            <TimeRangeSelector value={rangeKey} onChange={setRangeKey} />
          </>
        }
      />

      <KpiGrid kpis={data.kpis} />

      <ServiceFleetCharts data={data} status={status} />

      <ServiceTable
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
        onSelect={(service) => setSelectedId(service.id)}
        status={status}
      />

      <ServiceDetail detail={detail} now={data.generatedAt} onClose={() => setSelectedId(null)} />
    </div>
  );
}