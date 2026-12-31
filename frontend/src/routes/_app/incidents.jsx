import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { DEFAULT_RANGE } from "@/lib/monitoring/contracts";
import { buildIncidentDetail } from "@/lib/monitoring/views/incidents";
import { useMonitoring } from "@/context/MonitoringProvider";
import { useMonitoringQuery } from "@/hooks/useMonitoringQuery";
import { PageHeader } from "@/components/layout/PageHeader";
import { ClinicFilter } from "@/components/monitoring/ClinicFilter";
import { TimeRangeSelector } from "@/components/monitoring/TimeRangeSelector";
import { KpiGrid } from "@/components/overview/KpiGrid";
import { ErrorState, LoadingSkeleton, SimulatedBadge, StaleIndicator } from "@/components/monitoring/StateBlocks";
import { IncidentTable } from "@/components/incidents/IncidentTable";
import { IncidentDetail } from "@/components/incidents/IncidentDetail";
import { formatClock, formatNumber, formatPercent } from "@/lib/format";

export const Route = createFileRoute("/_app/incidents")({
  component: IncidentsPage,
  head: () => ({ meta: [{ title: "Incidents · Dentrooper 360" }] }),
});

const EMPTY_FILTERS = { status: null, severity: null, component: null, search: "" };

function IncidentsPage() {
  const { provider, snapshot } = useMonitoring();
  const [rangeKey, setRangeKey] = useState(DEFAULT_RANGE);
  const [customerId, setCustomerId] = useState(null);
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [sort, setSort] = useState({ key: "startedAt", dir: "desc" });
  const [page, setPage] = useState(1);
  const [selectedId, setSelectedId] = useState(null);

  const { data, isLoading, isError, error, refetch } = useMonitoringQuery(
    ["incidents", rangeKey, customerId, filters, sort, page],
    ({ staleAfterMs }) => provider.getIncidents({ rangeKey, customerId, filters, sort, page, pageSize: 12, staleAfterMs }),
  );

  const detail = useMemo(() => (selectedId ? buildIncidentDetail(snapshot, selectedId) : null), [selectedId, snapshot]);

  if (isError) {
    return (
      <div className="rounded-md border border-border bg-card">
        <ErrorState message={error?.message ?? "Incidents could not be loaded."} onRetry={refetch} />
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
        title="Incidents"
        description="Incidents detected automatically from component health thresholds, with the signal that opened each one. Detection is read-only: there is no assignment, acknowledgement or resolution workflow."
        badges={
          <>
            <SimulatedBadge compact />
            {data.telemetry.stale ? <StaleIndicator label="Telemetry delayed" /> : null}
          </>
        }
        meta={
          <>
            {data.scope.customerName ?? "All clinics"} · {formatNumber(data.summary.open)} open · {formatNumber(data.summary.resolved)} resolved in range ·{" "}
            {formatPercent(data.summary.openShare ?? 0, 0)} open · updated {formatClock(data.telemetry.lastTelemetryAt)}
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

      <IncidentTable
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
        onSelect={(incident) => setSelectedId(incident.id)}
        status={status}
      />

      <IncidentDetail detail={detail} onClose={() => setSelectedId(null)} />
    </div>
  );
}