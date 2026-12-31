import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { DEFAULT_RANGE } from "@/lib/monitoring/contracts";
import { useMonitoring } from "@/context/MonitoringProvider";
import { useMonitoringQuery } from "@/hooks/useMonitoringQuery";
import { PageHeader } from "@/components/layout/PageHeader";
import { ClinicFilter } from "@/components/monitoring/ClinicFilter";
import { TimeRangeSelector } from "@/components/monitoring/TimeRangeSelector";
import { KpiGrid } from "@/components/overview/KpiGrid";
import { ErrorState, LoadingSkeleton, SimulatedBadge, StaleIndicator } from "@/components/monitoring/StateBlocks";
import { OutboxCharts } from "@/components/outbox/OutboxCharts";
import { OutboxTables } from "@/components/outbox/OutboxTables";
import { OutboxRowDetail } from "@/components/outbox/OutboxRowDetail";
import { DISPLAY_TIME_ZONE, formatClock, formatDateTime, formatNumber } from "@/lib/format";

export const Route = createFileRoute("/_app/monitoring/outbox-queues")({
  validateSearch: (search) => ({ clinic: search.clinic ?? undefined }),
  component: OutboxQueuesPage,
  head: () => ({ meta: [{ title: "Outbox Queues · Dentrooper 360" }] }),
});

const EMPTY_FILTERS = { status: null, operation: null, entityType: null, batchId: null, search: "" };

function OutboxQueuesPage() {
  const { provider } = useMonitoring();
  const search = Route.useSearch();
  const [rangeKey, setRangeKey] = useState(DEFAULT_RANGE);
  const [customerId, setCustomerId] = useState(search.clinic ?? null);
  const [kind, setKind] = useState("both");
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [remoteSort, setRemoteSort] = useState({ key: "createdAt", dir: "desc" });
  const [coreSort, setCoreSort] = useState({ key: "createdAt", dir: "desc" });
  const [remotePage, setRemotePage] = useState(1);
  const [corePage, setCorePage] = useState(1);
  const [selected, setSelected] = useState(null);

  const { data, isLoading, isError, error, refetch } = useMonitoringQuery(
    ["outbox-queues", rangeKey, customerId, kind, filters, remoteSort, coreSort, remotePage, corePage],
    ({ staleAfterMs }) =>
      provider.getOutboxMonitor({ rangeKey, customerId, filters, remoteSort, coreSort, remotePage, corePage, pageSize: 12, staleAfterMs }),
  );

  const updateFilters = (patch) => {
    setFilters((current) => ({ ...current, ...patch }));
    setRemotePage(1);
    setCorePage(1);
  };

  const changeKind = (next) => {
    setKind(next);
    setFilters((current) => ({ ...current, status: null }));
    setRemotePage(1);
    setCorePage(1);
  };

  if (isError) {
    return (
      <div className="rounded-md border border-border bg-card">
        <ErrorState message={error?.message ?? "Queue telemetry could not be loaded."} onRetry={refetch} />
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
        title="Outbox Queues"
        description="Backlog, drain rate and stuck records across the remote mobile outbox and the Core database outbox, with their separate status models."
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
            {formatNumber(data.summary.combined.pending)} pending now · updated {formatClock(data.telemetry.lastTelemetryAt)} {DISPLAY_TIME_ZONE}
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

      <OutboxCharts data={data} status={status} />

      <OutboxTables
        data={data}
        kind={kind}
        onKindChange={changeKind}
        filters={filters}
        onFilterChange={updateFilters}
        remoteSort={remoteSort}
        coreSort={coreSort}
        onRemoteSortChange={(next) => {
          setRemoteSort(next);
          setRemotePage(1);
        }}
        onCoreSortChange={(next) => {
          setCoreSort(next);
          setCorePage(1);
        }}
        remotePage={remotePage}
        corePage={corePage}
        onRemotePageChange={setRemotePage}
        onCorePageChange={setCorePage}
        onSelect={setSelected}
        status={status}
      />

      <OutboxRowDetail selection={selected} clinics={data.clinicsForFilter} now={data.generatedAt} onClose={() => setSelected(null)} />
    </div>
  );
}