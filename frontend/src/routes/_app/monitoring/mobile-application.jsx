import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { DEFAULT_RANGE } from "@/lib/monitoring/contracts";
import { buildErrorGroupDetail } from "@/lib/monitoring/views/mobile";
import { useMonitoring } from "@/context/MonitoringProvider";
import { useMonitoringQuery } from "@/hooks/useMonitoringQuery";
import { PageHeader } from "@/components/layout/PageHeader";
import { ClinicFilter } from "@/components/monitoring/ClinicFilter";
import { TimeRangeSelector } from "@/components/monitoring/TimeRangeSelector";
import { KpiGrid } from "@/components/overview/KpiGrid";
import { ErrorState, LoadingSkeleton, SimulatedBadge, StaleIndicator } from "@/components/monitoring/StateBlocks";
import { MobileCharts } from "@/components/mobile/MobileCharts";
import { MobileErrorTable } from "@/components/mobile/MobileErrorTable";
import { MobileErrorDetail } from "@/components/mobile/MobileErrorDetail";
import { MobilePerformanceCard } from "@/components/mobile/MobilePerformanceCard";
import { FeaturePerformance, RenderingPerformance, ResourceUsage } from "@/components/mobile/AdvancedPerformance";
import { MobileNetworkCard } from "@/components/mobile/MobileNetworkCard";
import { DISPLAY_TIME_ZONE, formatClock, formatNumber } from "@/lib/format";

export const Route = createFileRoute("/_app/monitoring/mobile-application")({
  validateSearch: (search) => ({ clinic: search.clinic ?? undefined }),
  component: MobilePage,
  head: () => ({ meta: [{ title: "Mobile application · Dentrooper 360" }] }),
});

const EMPTY_ERROR_FILTERS = { category: null, platform: null, version: null, search: "" };

function MobilePage() {
  const { provider, snapshot } = useMonitoring();
  const search = Route.useSearch();
  const [rangeKey, setRangeKey] = useState(DEFAULT_RANGE);
  const [customerId, setCustomerId] = useState(search.clinic ?? null);
  const [filters, setFilters] = useState(EMPTY_ERROR_FILTERS);
  const [sort, setSort] = useState({ key: "occurrences", dir: "desc" });
  const [page, setPage] = useState(1);
  const [selectedGroup, setSelectedGroup] = useState(null);

  const { data, isLoading, isError, error, refetch } = useMonitoringQuery(
    ["mobile", rangeKey, customerId, filters, sort, page],
    ({ staleAfterMs }) => provider.getMobileMonitor({ rangeKey, customerId, errorFilters: filters, sort, errorPage: page, errorPageSize: 10, staleAfterMs }),
  );

  const detail = useMemo(() => (selectedGroup ? buildErrorGroupDetail(snapshot, selectedGroup.id, { rangeKey }) : null), [selectedGroup, snapshot, rangeKey]);

  const performance = useMonitoringQuery(["mobile-performance", rangeKey, customerId], () => provider.getMobilePerformance({ rangeKey }));

  if (isError) {
    return (
      <div className="rounded-md border border-border bg-card">
        <ErrorState message={error?.message ?? "Mobile monitoring could not be loaded."} onRetry={refetch} />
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
          {Array.from({ length: 10 }).map((_, index) => (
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
        title="Mobile application"
        description="React Native telemetry: device activity, application versions, runtime stability grouped by fingerprint, performance distributions and client-side network behaviour."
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
            {data.scope.customerName ?? "All clinics"} · {formatNumber(data.summary.devices)} registered · {formatNumber(data.summary.reporting)} reporting · updated{" "}
            {formatClock(data.telemetry.lastTelemetryAt)} {DISPLAY_TIME_ZONE} · native crash capture and rendering profiling continue in Crash monitoring
          </>
        }
        filters={
          <>
            <ClinicFilter value={customerId} onChange={setCustomerId} clinics={snapshot.customers} />
            <TimeRangeSelector value={rangeKey} onChange={setRangeKey} />
          </>
        }
      />

      <KpiGrid kpis={data.kpis} />

      <MobileCharts data={data} status={status} />

      <MobileErrorTable
        data={data}
        filters={filters}
        onFilterChange={(patch) => {
          setFilters((current) => ({ ...current, ...patch }));
          setPage(1);
        }}
        sort={sort}
        onSortChange={(next) => {
          setSort(next);
          setPage(1);
        }}
        page={page}
        onPageChange={setPage}
        onSelect={(group) => setSelectedGroup(group)}
        status={status}
      />

      <div className="grid gap-2.5 xl:grid-cols-2">
        <MobilePerformanceCard data={data} status={status} />
        <MobileNetworkCard data={data} status={status} />
      </div>

      {performance.data ? <RenderingPerformance data={performance.data} status={performance.isLoading ? "loading" : "ready"} /> : null}

      {performance.data ? <ResourceUsage data={performance.data} status={performance.isLoading ? "loading" : "ready"} /> : null}

      {performance.data ? <FeaturePerformance data={performance.data} status={performance.isLoading ? "loading" : "ready"} /> : null}

      <MobileErrorDetail detail={detail} onClose={() => setSelectedGroup(null)} />
    </div>
  );
}