import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { DEFAULT_RANGE, RELEASE_COMPONENT } from "@/lib/monitoring/contracts";
import { useMonitoring } from "@/context/MonitoringProvider";
import { useMonitoringQuery } from "@/hooks/useMonitoringQuery";
import { PageHeader } from "@/components/layout/PageHeader";
import { ChartCard } from "@/components/monitoring/ChartCard";
import { FilterSelect } from "@/components/monitoring/FilterSelect";
import { TimeRangeSelector } from "@/components/monitoring/TimeRangeSelector";
import { ErrorState, LoadingSkeleton, SimulatedBadge, StaleIndicator } from "@/components/monitoring/StateBlocks";
import { KpiGrid } from "@/components/overview/KpiGrid";
import { ReleaseCharts } from "@/components/releases/ReleaseCharts";
import { ReleaseTable } from "@/components/releases/ReleaseTable";
import { ReleaseComparison, ReleaseDetailPanel } from "@/components/releases/ReleaseDetail";
import { RegressionTable } from "@/components/releases/RegressionTable";
import { DISPLAY_TIME_ZONE, formatClock, formatNumber } from "@/lib/format";

export const Route = createFileRoute("/_app/monitoring/releases")({
  validateSearch: (search) => ({
    release: search.release ?? undefined,
    compare: search.compare ?? undefined,
    baseline: search.baseline ?? undefined,
  }),
  component: ReleasesPage,
  head: () => ({ meta: [{ title: "Release health · Dentrooper 360" }] }),
});

function ReleasesPage() {
  const { provider } = useMonitoring();
  const params = Route.useSearch();
  const [rangeKey, setRangeKey] = useState(DEFAULT_RANGE);
  const [filters, setFilters] = useState({ component: null, status: null, search: "" });
  const [sort, setSort] = useState({ key: "component", dir: "asc" });
  const [page, setPage] = useState(1);
  const [selectedReleaseId, setSelectedReleaseId] = useState(params.release ?? null);
  const [compareComponent, setCompareComponent] = useState(params.compare ?? RELEASE_COMPONENT.MOBILE);
  const [baselineId, setBaselineId] = useState(params.baseline ?? null);

  useEffect(() => {
    if (params.release) setSelectedReleaseId(params.release);
  }, [params.release]);

  const { data, isLoading, isError, error, refetch } = useMonitoringQuery(
    ["releases", rangeKey, filters, sort, page],
    ({ staleAfterMs }) => provider.getReleases({ rangeKey, filters, sort, page, pageSize: 12, staleAfterMs }),
  );

  const detail = useMonitoringQuery(["release", selectedReleaseId], () => provider.getReleaseDetail({ releaseId: selectedReleaseId, rangeKey }), {
    enabled: Boolean(selectedReleaseId),
  });

  const comparison = useMonitoringQuery(
    ["release-comparison", compareComponent, baselineId],
    () => provider.getReleaseComparison({ component: compareComponent, baselineId }),
    { enabled: Boolean(compareComponent) },
  );

  const regressions = useMonitoringQuery(["regressions", compareComponent], () => provider.getRegressions());

  if (isError) {
    return (
      <div className="rounded-md border border-border bg-card">
        <ErrorState message={error?.message ?? "Release health could not be loaded."} onRetry={refetch} />
      </div>
    );
  }

  if (!data) {
    return (
      <div className="space-y-3">
        <div className="rounded-md border border-border bg-card p-4">
          <LoadingSkeleton rows={2} />
        </div>
        <div className="grid grid-cols-2 gap-2.5 md:grid-cols-3 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, index) => (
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
        title="Release health"
        description="Mobile versions, backend versions, Windows service versions and database schema versions. Adoption, stability and performance per release, with a comparison that always shows its sample size."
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
            {formatNumber(data.summary.total)} releases · {formatNumber(data.summary.detected)} detected regressions · {formatNumber(data.summary.insufficient)} awaiting samples ·
            updated {formatClock(data.telemetry.lastTelemetryAt)} {DISPLAY_TIME_ZONE}
          </>
        }
        filters={<TimeRangeSelector value={rangeKey} onChange={setRangeKey} />}
      />

      <KpiGrid kpis={data.kpis} />

      <ReleaseCharts data={data} status={status} />

      <ChartCard
        title="Releases"
        description="Every tracked version with its own adoption, error rate and stability. Select a release to inspect it."
        status={status}
        emptyTitle="No releases tracked"
        actions={
          <div className="flex flex-wrap items-center gap-1.5">
            <FilterSelect label="Component" value={filters.component} onChange={(value) => { setFilters((current) => ({ ...current, component: value })); setPage(1); }} options={data.facets.components} />
            <FilterSelect label="Status" value={filters.status} onChange={(value) => { setFilters((current) => ({ ...current, status: value })); setPage(1); }} options={data.facets.statuses} />
          </div>
        }
      >
        <ReleaseTable data={data} sort={sort} onSortChange={(next) => { setSort(next); setPage(1); }} page={page} onPageChange={setPage} onSelect={(row) => setSelectedReleaseId(row.id)} status={status} />
      </ChartCard>

      <div className="grid gap-2.5 lg:grid-cols-[minmax(0,240px)_minmax(0,1fr)]">
        <ChartCard title="Compare" description="Choose the component to compare" status={status} emptyTitle="No components">
          <div className="space-y-2">
            <FilterSelect label="Component" value={compareComponent} onChange={(value) => setCompareComponent(value ?? RELEASE_COMPONENT.MOBILE)} options={data.facets.components} allLabel="Mobile application" />
            {comparison.data ? (
              <FilterSelect
                label="Baseline"
                value={baselineId}
                onChange={(value) => setBaselineId(value)}
                options={comparison.data.options.filter((option) => option.value !== comparison.data.current.id)}
                allLabel={`${comparison.data.options.find((option) => option.value !== comparison.data.current.id)?.label ?? "Previous"} (default)`}
              />
            ) : null}
            <p className="text-[10.5px] leading-relaxed text-muted-foreground">
              Versions are normalised over their own requests, sessions and executions. More traffic never counts as a regression.
            </p>
          </div>
        </ChartCard>

        <ReleaseComparison comparison={comparison.data} status={comparison.isLoading ? "loading" : "ready"} />
      </div>

      {regressions.data ? <RegressionTable regressions={regressions.data} status={regressions.isLoading ? "loading" : "ready"} /> : null}

      <ReleaseDetailPanel
        detail={detail.data}
        open={Boolean(selectedReleaseId && detail.data)}
        onOpenChange={(open) => !open && setSelectedReleaseId(null)}
        comparison={{ baselineId }}
        onCompareChange={({ baselineId: next }) => setBaselineId(next)}
      />
    </div>
  );
}