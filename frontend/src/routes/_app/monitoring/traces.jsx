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
import { TraceCharts } from "@/components/traces/TraceCharts";
import { TraceTable } from "@/components/traces/TraceTable";
import { TraceDetail } from "@/components/traces/TraceDetail";
import { DependencyView } from "@/components/traces/DependencyView";
import { DISPLAY_TIME_ZONE, formatClock, formatNumber } from "@/lib/format";

export const Route = createFileRoute("/_app/monitoring/traces")({
  validateSearch: (search) => ({
    clinic: search.clinic ?? undefined,
    trace: search.trace ?? undefined,
    status: search.status ?? undefined,
    operation: search.operation ?? undefined,
  }),
  component: TracesPage,
  head: () => ({ meta: [{ title: "Distributed traces · Dentrooper 360" }] }),
});

const EMPTY_FILTERS = { status: null, operation: null, component: null, durationBand: null, search: "" };

function TracesPage() {
  const { provider, snapshot } = useMonitoring();
  const params = Route.useSearch();
  const [rangeKey, setRangeKey] = useState(DEFAULT_RANGE);
  const [customerId, setCustomerId] = useState(params.clinic ?? null);
  const [filters, setFilters] = useState({ ...EMPTY_FILTERS, status: params.status ?? null, operation: params.operation ?? null });
  const [sort, setSort] = useState({ key: "startedAt", dir: "desc" });
  const [page, setPage] = useState(1);
  const [selectedTraceId, setSelectedTraceId] = useState(params.trace ?? null);

  useEffect(() => {
    if (params.trace) setSelectedTraceId(params.trace);
  }, [params.trace]);

  const { data, isLoading, isError, error, refetch } = useMonitoringQuery(
    ["traces", rangeKey, customerId, filters, sort, page],
    ({ staleAfterMs }) => provider.getTraces({ rangeKey, customerId, filters, sort, page, pageSize: 15, staleAfterMs }),
  );

  const detailQuery = useMonitoringQuery(["trace", selectedTraceId, rangeKey], () => provider.getTraceDetail({ traceId: selectedTraceId, rangeKey }), {
    enabled: Boolean(selectedTraceId),
  });

  const dependencies = useMonitoringQuery(["dependencies", rangeKey], () => provider.getDependencies({ rangeKey }));

  if (isError) {
    return (
      <div className="rounded-md border border-border bg-card">
        <ErrorState message={error?.message ?? "Traces could not be loaded."} onRetry={refetch} />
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
          {Array.from({ length: 5 }).map((_, index) => (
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
        title="Distributed traces"
        description="One operation followed across the mobile application, backend API, synchronization engine, Windows service and databases. Total duration is wall-clock, so overlapping spans are never summed."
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
            {formatNumber(data.summary.total)} traces · {formatNumber(data.summary.failed)} failed · {formatNumber(data.summary.incomplete)} partially captured · updated{" "}
            {formatClock(data.telemetry.lastTelemetryAt)} {DISPLAY_TIME_ZONE} · traces are sampled at 25%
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

      <TraceCharts data={data} status={status} />

      <ChartCard
        title="Trace explorer"
        description="Filter by status, operation, component and duration. A partially captured trace stays partially captured."
        status={status}
        emptyTitle="No traces in this range"
        actions={
          <div className="flex flex-wrap items-center gap-1.5">
            <FilterSelect label="Status" value={filters.status} onChange={(value) => { setFilters((current) => ({ ...current, status: value })); setPage(1); }} options={data.facets.statuses} />
            <FilterSelect
              label="Operation"
              value={filters.operation}
              onChange={(value) => { setFilters((current) => ({ ...current, operation: value })); setPage(1); }}
              options={data.facets.operations}
            />
            <FilterSelect
              label="Component"
              value={filters.component}
              onChange={(value) => { setFilters((current) => ({ ...current, component: value })); setPage(1); }}
              options={data.facets.components}
            />
            <FilterSelect
              label="Duration"
              value={filters.durationBand}
              onChange={(value) => { setFilters((current) => ({ ...current, durationBand: value })); setPage(1); }}
              options={data.facets.durations}
            />
            <SearchInput
              value={filters.search}
              onChange={(value) => { setFilters((current) => ({ ...current, search: value })); setPage(1); }}
              placeholder="Trace, correlation, workflow"
              className="max-w-[190px]"
            />
          </div>
        }
      >
        <TraceTable data={data} sort={sort} onSortChange={(next) => { setSort(next); setPage(1); }} page={page} onPageChange={setPage} onSelect={(row) => setSelectedTraceId(row.traceId)} status={status} />
      </ChartCard>

      {dependencies.data ? <DependencyView data={dependencies.data} status={dependencies.isLoading ? "loading" : "ready"} /> : null}

      <ChartCard
        title="Long-running workflows"
        description="Workflows correlate several individual request traces; a single trace never stands in for the whole workflow."
        status={status}
        emptyTitle="No workflows tracked"
        footer="A workflow's duration covers the whole run. Individual traces inside it are correlated by identifier, not concatenated."
      >
        <div className="divide-y divide-border/60">
          {data.workflows.map((workflow) => (
            <div key={workflow.id} className="flex flex-wrap items-center justify-between gap-2 py-1.5 text-[11.5px]">
              <span className="min-w-0 flex-1 truncate text-foreground">{workflow.name}</span>
              <span className="font-mono text-[10.5px] text-muted-foreground">{workflow.id}</span>
              <span className="tnum text-[11px] text-muted-foreground">{formatNumber(workflow.traceIds.length)} traces</span>
              <span className="tnum text-[11px] text-muted-foreground">{formatNumber(workflow.batchIds.length)} batches</span>
              <span className={workflow.status === "running" ? "text-[11px] font-medium text-info" : workflow.status === "error" ? "text-[11px] font-medium text-danger" : "text-[11px] font-medium text-success"}>
                {workflow.status}
              </span>
            </div>
          ))}
        </div>
      </ChartCard>

      <TraceDetail detail={detailQuery.data} open={Boolean(selectedTraceId && detailQuery.data)} onOpenChange={(open) => !open && setSelectedTraceId(null)} />
    </div>
  );
}