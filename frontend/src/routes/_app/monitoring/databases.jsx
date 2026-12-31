import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { DEFAULT_RANGE } from "@/lib/monitoring/contracts";
import { buildDatabaseDetail } from "@/lib/monitoring/views/databases";
import { useMonitoring } from "@/context/MonitoringProvider";
import { useMonitoringQuery } from "@/hooks/useMonitoringQuery";
import { PageHeader } from "@/components/layout/PageHeader";
import { ClinicFilter } from "@/components/monitoring/ClinicFilter";
import { TimeRangeSelector } from "@/components/monitoring/TimeRangeSelector";
import { KpiGrid } from "@/components/overview/KpiGrid";
import { ErrorState, LoadingSkeleton, SimulatedBadge, StaleIndicator } from "@/components/monitoring/StateBlocks";
import { DatabaseCharts } from "@/components/databases/DatabaseCharts";
import { DatabaseTable } from "@/components/databases/DatabaseTable";
import { DatabaseDetail } from "@/components/databases/DatabaseDetail";
import { DatabaseMobileCard } from "@/components/databases/DatabaseMobileCard";
import { QueryPerformanceTable } from "@/components/databases/QueryPerformanceTable";
import { ContentionCard, EfficiencyCard } from "@/components/databases/ContentionCard";
import { ChartCard } from "@/components/monitoring/ChartCard";
import { FilterSelect } from "@/components/monitoring/FilterSelect";
import { DISPLAY_TIME_ZONE, formatClock, formatNumber } from "@/lib/format";

export const Route = createFileRoute("/_app/monitoring/databases")({
  validateSearch: (search) => ({ clinic: search.clinic ?? undefined }),
  component: DatabasesPage,
  head: () => ({ meta: [{ title: "Databases · Dentrooper 360" }] }),
});

const EMPTY_FILTERS = { engine: null, state: null, migration: null, connectivity: null, search: "" };

function DatabasesPage() {
  const { provider, snapshot } = useMonitoring();
  const search = Route.useSearch();
  const [rangeKey, setRangeKey] = useState(DEFAULT_RANGE);
  const [customerId, setCustomerId] = useState(search.clinic ?? null);
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [sort, setSort] = useState({ key: "name", dir: "asc" });
  const [page, setPage] = useState(1);
  const [selectedId, setSelectedId] = useState(null);

  const { data, isLoading, isError, error, refetch } = useMonitoringQuery(
    ["databases", rangeKey, customerId, filters, sort, page],
    ({ staleAfterMs }) => provider.getDatabaseMonitor({ rangeKey, customerId, filters, sort, page, pageSize: 10, staleAfterMs }),
  );

  const detail = useMemo(() => (selectedId ? buildDatabaseDetail(snapshot, selectedId, { rangeKey }) : null), [selectedId, snapshot, rangeKey]);

  const [querySort, setQuerySort] = useState({ key: "totalDurationMs", dir: "desc" });
  const [queryPage, setQueryPage] = useState(1);
  const [queryFilters, setQueryFilters] = useState({ engine: null, category: null });

  const queries = useMonitoringQuery(["query-performance", rangeKey, queryFilters, querySort, queryPage], () =>
    provider.getQueryPerformance({ rangeKey, filters: queryFilters, sort: querySort, page: queryPage, pageSize: 10 }),
  );

  if (isError) {
    return (
      <div className="rounded-md border border-border bg-card">
        <ErrorState message={error?.message ?? "Database monitoring could not be loaded."} onRetry={refetch} />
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
        title="Databases"
        description="Three database layers with different collection capabilities: the centralized remote SQL Server, customer-side Core databases reached through the Windows service, and local mobile SQLite stores."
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
            {data.scope.customerName ?? "All clinics"} · {formatNumber(data.summary.connected)} of {formatNumber(data.summary.total)} instances connected · updated{" "}
            {formatClock(data.telemetry.lastTelemetryAt)} {DISPLAY_TIME_ZONE} · Core diagnostics marked unsupported are not estimated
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

      <DatabaseCharts data={data} status={status} />

      <div className="grid gap-2.5 xl:grid-cols-[1.6fr_1fr]">
        <DatabaseTable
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
          onSelect={(instance) => setSelectedId(instance.id)}
          status={status}
        />
        <div className="space-y-2.5">
          <DatabaseMobileCard data={data} status={status} />
          <section className="rounded-md border border-border bg-card px-4 py-3">
            <h2 className="text-[12.5px] font-semibold tracking-tight text-foreground">Capability by engine</h2>
            <p className="mt-0.5 text-[11px] text-muted-foreground">Metrics the collector can and cannot obtain</p>
            <ul className="mt-2 space-y-1">
              {[
                { label: "Remote SQL Server", rows: data.support.remote },
                { label: "Core SQL Server", rows: data.support.core },
                { label: "Mobile SQLite", rows: data.support.mobile },
              ].map((engine) => (
                <li key={engine.label} className="flex items-center justify-between gap-2 border-b border-border/60 py-1 last:border-0">
                  <span className="text-[11.5px] text-foreground">{engine.label}</span>
                  <span className="tnum text-[10.5px] text-muted-foreground">
                    {engine.rows.filter((row) => row.available).length} of {engine.rows.length} metrics
                  </span>
                </li>
              ))}
            </ul>
            <p className="mt-2 text-[10.5px] leading-relaxed text-muted-foreground">
              Unsupported metrics are reported as unsupported rather than shown as zero, so a blind spot is never mistaken for a healthy value.
            </p>
          </section>
        </div>
      </div>

      {queries.data ? (
        <>
          <ChartCard
            title="Query performance"
            description="Normalized fingerprints only. Sort by total execution cost to find where database time is spent."
            status={queries.isLoading ? "loading" : "ready"}
            emptyTitle="No normalized queries"
            actions={
              <div className="flex flex-wrap items-center gap-1.5">
                <FilterSelect
                  label="Engine"
                  value={queryFilters.engine}
                  onChange={(value) => {
                    setQueryFilters((current) => ({ ...current, engine: value }));
                    setQueryPage(1);
                  }}
                  options={queries.data.facets.engines}
                />
                <FilterSelect
                  label="Category"
                  value={queryFilters.category}
                  onChange={(value) => {
                    setQueryFilters((current) => ({ ...current, category: value }));
                    setQueryPage(1);
                  }}
                  options={queries.data.facets.categories}
                />
              </div>
            }
            footer={`${formatNumber(queries.data.summary.executions)} executions · ${formatNumber(Math.round(queries.data.summary.totalDurationMs / 60_000))} min total time · ${formatNumber(queries.data.summary.failures)} failures`}
          >
            <QueryPerformanceTable
              data={queries.data}
              sort={querySort}
              onSortChange={(next) => {
                setQuerySort(next);
                setQueryPage(1);
              }}
              page={queryPage}
              onPageChange={setQueryPage}
              status={queries.isLoading ? "loading" : "ready"}
            />
          </ChartCard>

          <div className="grid gap-2.5 xl:grid-cols-2">
            <ContentionCard data={queries.data} status={queries.isLoading ? "loading" : "ready"} />
            <EfficiencyCard data={queries.data} status={queries.isLoading ? "loading" : "ready"} />
          </div>
        </>
      ) : null}

      <DatabaseDetail detail={detail} onClose={() => setSelectedId(null)} />
    </div>
  );
}