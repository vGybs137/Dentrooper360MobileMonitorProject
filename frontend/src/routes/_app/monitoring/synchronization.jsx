import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { DEFAULT_RANGE } from "@/lib/monitoring/contracts";
import { relatedSyncExecutions } from "@/lib/monitoring/views/sync";
import { useMonitoring } from "@/context/MonitoringProvider";
import { useMonitoringQuery } from "@/hooks/useMonitoringQuery";
import { PageHeader } from "@/components/layout/PageHeader";
import { ClinicFilter } from "@/components/monitoring/ClinicFilter";
import { TimeRangeSelector } from "@/components/monitoring/TimeRangeSelector";
import { KpiGrid } from "@/components/overview/KpiGrid";
import { ErrorState, LoadingSkeleton, SimulatedBadge, StaleIndicator } from "@/components/monitoring/StateBlocks";
import { SyncCharts } from "@/components/sync/SyncCharts";
import { SyncExecutionTable } from "@/components/sync/SyncExecutionTable";
import { SyncExecutionDetail } from "@/components/sync/SyncExecutionDetail";
import { DelayedClinicsCard } from "@/components/sync/DelayedClinicsCard";
import { RunningExecutionsCard } from "@/components/sync/RunningExecutionsCard";
import { DISPLAY_TIME_ZONE, formatClock, formatDateTime, formatNumber } from "@/lib/format";

export const Route = createFileRoute("/_app/monitoring/synchronization")({
  validateSearch: (search) => ({ clinic: search.clinic ?? undefined }),
  component: SynchronizationPage,
  head: () => ({ meta: [{ title: "Synchronization · Dentrooper 360" }] }),
});

const EMPTY_FILTERS = { direction: null, status: null, entityType: null, errorCode: null, batchId: null, search: "" };

function SynchronizationPage() {
  const { provider, snapshot } = useMonitoring();
  const search = Route.useSearch();
  const [rangeKey, setRangeKey] = useState(DEFAULT_RANGE);
  const [customerId, setCustomerId] = useState(search.clinic ?? null);
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [sort, setSort] = useState({ key: "startedAt", dir: "desc" });
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState(null);

  const { data, isLoading, isError, error, refetch } = useMonitoringQuery(
    ["synchronization", rangeKey, customerId, filters, sort, page],
    ({ staleAfterMs }) => provider.getSyncMonitor({ rangeKey, customerId, filters, sort, page, pageSize: 15, staleAfterMs }),
  );

  const related = useMemo(() => (selected ? relatedSyncExecutions(snapshot, selected) : []), [selected, snapshot]);
  const events = useMemo(
    () => (selected ? snapshot.events.filter((event) => event.correlationId === selected.correlationId).slice(0, 8) : []),
    [selected, snapshot],
  );

  const updateFilters = (patch) => {
    setFilters((current) => ({ ...current, ...patch }));
    setPage(1);
  };

  if (isError) {
    return (
      <div className="rounded-md border border-border bg-card">
        <ErrorState message={error?.message ?? "Synchronization history could not be loaded."} onRetry={refetch} />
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
        title="Synchronization"
        description="Execution volume, direction split, record operations, latency and clinic freshness across the Core push/pull and mobile push/pull operations."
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
            {data.scope.customerName ?? "All clinics"} · {formatDateTime(data.range.from)} – {formatDateTime(data.range.to)} {DISPLAY_TIME_ZONE} ·{" "}
            {formatNumber(data.executions.total)} buffered runs in range · updated {formatClock(data.telemetry.lastTelemetryAt)} {DISPLAY_TIME_ZONE}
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

      <SyncCharts data={data} status={status} />

      <div className="grid gap-2.5 xl:grid-cols-[1.5fr_1fr]">
        <DelayedClinicsCard data={data} status={status} />
        <RunningExecutionsCard data={data} clinics={data.clinicsForFilter} now={data.generatedAt} status={status} onSelect={(execution) => setSelected(execution)} />
      </div>

      <SyncExecutionTable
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
        onSelect={(execution) => setSelected(execution)}
        status={status}
      />

      <SyncExecutionDetail
        execution={selected}
        clinics={data.clinicsForFilter}
        services={snapshot.services}
        related={related}
        events={events}
        onClose={() => setSelected(null)}
        onSelectExecution={(execution) => setSelected(execution)}
      />
    </div>
  );
}