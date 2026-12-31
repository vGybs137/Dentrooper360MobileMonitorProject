import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { DEFAULT_RANGE } from "@/lib/monitoring/contracts";
import { useMonitoring } from "@/context/MonitoringProvider";
import { useMonitoringQuery } from "@/hooks/useMonitoringQuery";
import { PageHeader } from "@/components/layout/PageHeader";
import { ChartCard } from "@/components/monitoring/ChartCard";
import { ClinicFilter } from "@/components/monitoring/ClinicFilter";
import { FilterSelect } from "@/components/monitoring/FilterSelect";
import { SearchInput } from "@/components/monitoring/SearchInput";
import { TimeRangeSelector } from "@/components/monitoring/TimeRangeSelector";
import { ErrorState, LoadingSkeleton, SimulatedBadge, StaleIndicator } from "@/components/monitoring/StateBlocks";
import { KpiGrid } from "@/components/overview/KpiGrid";
import { CrashCharts } from "@/components/crashes/CrashCharts";
import { CrashTable } from "@/components/crashes/CrashTable";
import { CrashDetail } from "@/components/crashes/CrashDetail";
import { DISPLAY_TIME_ZONE, formatClock, formatNumber } from "@/lib/format";

export const Route = createFileRoute("/_app/monitoring/crashes")({
  validateSearch: (search) => ({
    clinic: search.clinic ?? undefined,
    group: search.group ?? undefined,
    version: search.version ?? undefined,
  }),
  component: CrashesPage,
  head: () => ({ meta: [{ title: "Crash monitoring · Dentrooper 360" }] }),
});

const EMPTY_FILTERS = { category: null, platform: null, version: null, symbolication: null, search: "" };

function CrashesPage() {
  const { provider, snapshot } = useMonitoring();
  const params = Route.useSearch();
  const [rangeKey, setRangeKey] = useState(DEFAULT_RANGE);
  const [customerId, setCustomerId] = useState(params.clinic ?? null);
  const [filters, setFilters] = useState({ ...EMPTY_FILTERS, version: params.version ?? null });
  const [sort, setSort] = useState({ key: "lastAt", dir: "desc" });
  const [page, setPage] = useState(1);
  const [selectedGroupId, setSelectedGroupId] = useState(params.group ?? null);

  useEffect(() => {
    if (params.group) setSelectedGroupId(params.group);
  }, [params.group]);

  const { data, isLoading, isError, error, refetch } = useMonitoringQuery(
    ["crashes", rangeKey, customerId, filters, sort, page],
    ({ staleAfterMs }) => provider.getCrashes({ rangeKey, customerId, filters, sort, page, pageSize: 12, staleAfterMs }),
  );

  const detail = useMonitoringQuery(["crash", selectedGroupId], () => provider.getCrashDetail({ groupId: selectedGroupId }), {
    enabled: Boolean(selectedGroupId),
  });

  if (isError) {
    return (
      <div className="rounded-md border border-border bg-card">
        <ErrorState message={error?.message ?? "Crash monitoring could not be loaded."} onRetry={refetch} />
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
        title="Crash monitoring"
        description="Native crashes on Android and iOS, grouped by a stable fingerprint. Native crashes stay separate from JavaScript runtime errors while sharing one stability picture."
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
            {formatNumber(data.summary.crashes)} crashes · {formatNumber(data.summary.groups)} groups · {formatNumber(data.summary.affectedDevices)} devices ·{" "}
            {formatNumber(data.summary.pendingUpload)} awaiting upload · updated {formatClock(data.telemetry.lastTelemetryAt)} {DISPLAY_TIME_ZONE}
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

      <CrashCharts data={data} status={status} />

      <ChartCard
        title="Crash explorer"
        description="Each group is one defect. A report is only counted once it has been uploaded, which may be the next launch."
        status={status}
        emptyTitle="No crash groups in this range"
        actions={
          <div className="flex flex-wrap items-center gap-1.5">
            <FilterSelect label="Category" value={filters.category} onChange={(value) => { setFilters((current) => ({ ...current, category: value })); setPage(1); }} options={data.facets.categories} />
            <FilterSelect label="Platform" value={filters.platform} onChange={(value) => { setFilters((current) => ({ ...current, platform: value })); setPage(1); }} options={data.facets.platforms} />
            <FilterSelect label="Version" value={filters.version} onChange={(value) => { setFilters((current) => ({ ...current, version: value })); setPage(1); }} options={data.facets.versions} />
            <FilterSelect
              label="Symbols"
              value={filters.symbolication}
              onChange={(value) => { setFilters((current) => ({ ...current, symbolication: value })); setPage(1); }}
              options={data.facets.symbolication}
            />
            <SearchInput
              value={filters.search}
              onChange={(value) => { setFilters((current) => ({ ...current, search: value })); setPage(1); }}
              placeholder="Message or fingerprint"
              className="max-w-[180px]"
            />
          </div>
        }
      >
        <CrashTable data={data} sort={sort} onSortChange={(next) => { setSort(next); setPage(1); }} page={page} onPageChange={setPage} onSelect={(row) => setSelectedGroupId(row.id)} status={status} />
      </ChartCard>

      <CrashDetail detail={detail.data} open={Boolean(selectedGroupId && detail.data)} onOpenChange={(open) => !open && setSelectedGroupId(null)} />
    </div>
  );
}