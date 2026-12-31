import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { DEFAULT_RANGE } from "@/lib/monitoring/contracts";
import { buildEndpointDetail } from "@/lib/monitoring/views/api";
import { requestInvestigation } from "@/lib/monitoring/views/investigation";
import { useMonitoring } from "@/context/MonitoringProvider";
import { useMonitoringQuery } from "@/hooks/useMonitoringQuery";
import { PageHeader } from "@/components/layout/PageHeader";
import { ClinicFilter } from "@/components/monitoring/ClinicFilter";
import { TimeRangeSelector } from "@/components/monitoring/TimeRangeSelector";
import { KpiGrid } from "@/components/overview/KpiGrid";
import { ErrorState, LoadingSkeleton, SimulatedBadge, StaleIndicator } from "@/components/monitoring/StateBlocks";
import { ApiCharts } from "@/components/api/ApiCharts";
import { ApiEndpointTable } from "@/components/api/ApiEndpointTable";
import { ApiRequestTable } from "@/components/api/ApiRequestTable";
import { ApiRuntimeCard } from "@/components/api/ApiRuntimeCard";
import { ApiEndpointDetail } from "@/components/api/ApiEndpointDetail";
import { ApiRequestDetail } from "@/components/api/ApiRequestDetail";
import { RegressionCard } from "@/components/releases/RegressionTable";
import { DISPLAY_TIME_ZONE, formatClock, formatNumber } from "@/lib/format";

export const Route = createFileRoute("/_app/monitoring/backend-api")({
  validateSearch: (search) => ({ clinic: search.clinic ?? undefined }),
  component: BackendApiPage,
  head: () => ({ meta: [{ title: "Backend API · Dentrooper 360" }] }),
});

const EMPTY_FILTERS = { method: null, category: null, statusClass: null, search: "" };
const EMPTY_REQUEST_FILTERS = { outcome: null, source: null, route: null, errorsOnly: false, search: "" };

function BackendApiPage() {
  const { provider, snapshot } = useMonitoring();
  const search = Route.useSearch();
  const [rangeKey, setRangeKey] = useState(DEFAULT_RANGE);
  const [customerId, setCustomerId] = useState(search.clinic ?? null);
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [sort, setSort] = useState({ key: "requests", dir: "desc" });
  const [page, setPage] = useState(1);
  const [requestFilters, setRequestFilters] = useState(EMPTY_REQUEST_FILTERS);
  const [requestPage, setRequestPage] = useState(1);
  const [selectedEndpoint, setSelectedEndpoint] = useState(null);
  const [selectedRequest, setSelectedRequest] = useState(null);

  const { data, isLoading, isError, error, refetch } = useMonitoringQuery(
    ["backend-api", rangeKey, customerId, filters, sort, page, requestFilters, requestPage],
    ({ staleAfterMs }) =>
      provider.getApiMonitor({ rangeKey, customerId, filters, sort, page, pageSize: 10, requestFilters, requestPage, requestPageSize: 15, staleAfterMs }),
  );

  const endpointDetail = useMemo(
    () => (selectedEndpoint ? buildEndpointDetail(snapshot, { route: selectedEndpoint.route, method: selectedEndpoint.method, rangeKey }) : null),
    [selectedEndpoint, snapshot, rangeKey],
  );
  const requestDetail = useMemo(() => (selectedRequest ? requestInvestigation(snapshot, selectedRequest.id) : null), [selectedRequest, snapshot]);
  const regressions = useMonitoringQuery(["regressions", "backend_api"], () => provider.getRegressions({ component: "backend_api" }));

  if (isError) {
    return (
      <div className="rounded-md border border-border bg-card">
        <ErrorState message={error?.message ?? "Backend API monitoring could not be loaded."} onRetry={refetch} />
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
        title="Backend API"
        description="Request instrumentation across the ASP.NET Core middleware pipeline: availability, traffic, latency percentiles, status classification, endpoint performance and sanitized request inspection."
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
            {data.scope.customerName ?? "All clinics"} · v{data.backend.version} · {data.backend.instances.length} instances · updated{" "}
            {formatClock(data.telemetry.lastTelemetryAt)} {DISPLAY_TIME_ZONE} · runtime metrics are a simulated extension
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

      <ApiCharts data={data} status={status} />

      {regressions.data ? (
        <RegressionCard
          regressions={[...regressions.data.detected, ...regressions.data.insufficient]}
          component="backend_api"
          status={regressions.isLoading ? "loading" : "ready"}
        />
      ) : null}

      <div className="grid gap-2.5 xl:grid-cols-[1.6fr_1fr]">
        <ChartCardWrapper data={data} status={status} />
        <ApiRuntimeCard data={data} status={status} />
      </div>

      <ApiEndpointTable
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
        onSelect={(endpoint) => setSelectedEndpoint({ route: endpoint.route, method: endpoint.method })}
        status={status}
      />

      <ApiRequestTable
        data={data}
        filters={requestFilters}
        onFilterChange={(patch) => {
          setRequestFilters((current) => ({ ...current, ...patch }));
          setRequestPage(1);
        }}
        requestPage={requestPage}
        onPageChange={setRequestPage}
        onSelect={(request) => setSelectedRequest(request)}
        status={status}
      />

      <ApiEndpointDetail detail={endpointDetail} onClose={() => setSelectedEndpoint(null)} />
      <ApiRequestDetail detail={requestDetail} onClose={() => setSelectedRequest(null)} />
    </div>
  );
}

/** Sources breakdown rendered as a compact card beside the runtime panel. */
function ChartCardWrapper({ data, status }) {
  return (
    <section className="rounded-md border border-border bg-card">
      <header className="border-b border-border px-4 py-3">
        <h2 className="text-[12.5px] font-semibold tracking-tight text-foreground">Requests by source</h2>
        <p className="mt-0.5 text-[11px] text-muted-foreground">Mobile applications, Windows services and other authorized clients</p>
      </header>
      <div className="divide-y divide-border">
        {data.sources.map((row) => (
          <div key={row.source} className="flex items-center justify-between gap-3 px-4 py-2">
            <div className="min-w-0">
              <div className="text-[12px] text-foreground">{row.label}</div>
              <div className="text-[10.5px] text-muted-foreground">{formatNumber(row.requests)} requests</div>
            </div>
            <div className="text-right">
              <div className="tnum text-[12px] text-foreground">{formatNumber(row.errors)} errors</div>
              <div className="tnum text-[10.5px] text-muted-foreground">{row.errorRate === null ? "no samples" : `${row.errorRate.toFixed(2)}%`}</div>
            </div>
          </div>
        ))}
      </div>
      <p className="border-t border-border px-4 py-2 text-[10.5px] leading-relaxed text-muted-foreground">
        Separating sources is what makes a client-specific failure visible without blaming the backend.
      </p>
    </section>
  );
}