import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { DEFAULT_RANGE } from "@/lib/monitoring/contracts";
import { relatedLogs } from "@/lib/monitoring/views/logs";
import { useMonitoring } from "@/context/MonitoringProvider";
import { useMonitoringQuery } from "@/hooks/useMonitoringQuery";
import { PageHeader } from "@/components/layout/PageHeader";
import { TimeRangeSelector } from "@/components/monitoring/TimeRangeSelector";
import { ErrorState, LoadingSkeleton, SimulatedBadge, StaleIndicator } from "@/components/monitoring/StateBlocks";
import { LogTable } from "@/components/system-logs/LogTable";
import { LogDetail } from "@/components/system-logs/LogDetail";
import { DistributionChart } from "@/components/monitoring/DistributionChart";
import { ChartCard } from "@/components/monitoring/ChartCard";
import { formatClock, formatNumber } from "@/lib/format";

export const Route = createFileRoute("/_app/monitoring/system-logs")({
  validateSearch: (search) => ({
    clinic: search.clinic ?? undefined,
    deviceId: search.deviceId ?? undefined,
    correlationId: search.correlationId ?? undefined,
    search: search.search ?? undefined,
  }),
  component: SystemLogsPage,
  head: () => ({ meta: [{ title: "System logs · Dentrooper 360" }] }),
});

const EMPTY_FILTERS = { severity: null, source: null, clinic: null, errorCode: null, search: "" };

function SystemLogsPage() {
  const { provider, snapshot } = useMonitoring();
  const params = Route.useSearch();
  const [rangeKey, setRangeKey] = useState(DEFAULT_RANGE);
  const [filters, setFilters] = useState({
    ...EMPTY_FILTERS,
    clinic: params.clinic ?? null,
    deviceId: params.deviceId ?? null,
    correlationId: params.correlationId ?? null,
    search: params.search ?? "",
  });
  const [sort, setSort] = useState({ key: "timestamp", dir: "desc" });
  const [page, setPage] = useState(1);
  const [selectedId, setSelectedId] = useState(null);

  const { data, isLoading, isError, error, refetch } = useMonitoringQuery(
    ["system-logs", rangeKey, filters, sort, page],
    ({ staleAfterMs }) => provider.getLogs({ rangeKey, filters, sort, page, pageSize: 25, staleAfterMs }),
  );

  const detail = useMemo(() => {
    if (!selectedId) return null;
    const log = snapshot.logs.find((entry) => entry.id === selectedId) ?? null;
    return log ? { log, related: relatedLogs(snapshot, log) } : null;
  }, [selectedId, snapshot]);

  if (isError) {
    return (
      <div className="rounded-md border border-border bg-card">
        <ErrorState message={error?.message ?? "System logs could not be loaded."} onRetry={refetch} />
      </div>
    );
  }

  if (!data) {
    return (
      <div className="rounded-md border border-border bg-card p-4">
        <LoadingSkeleton rows={6} />
      </div>
    );
  }

  const status = isLoading ? "loading" : "ready";

  return (
    <div className="space-y-3">
      <PageHeader
        title="System logs"
        description="Unified structured log explorer across the backend API, authentication, synchronization, Windows services, mobile applications, database diagnostics and licensing."
        badges={
          <>
            <SimulatedBadge compact />
            {data.telemetry.stale ? <StaleIndicator label="Telemetry delayed" /> : null}
          </>
        }
        meta={
          <>
            {formatNumber(data.summary.total)} retained entries in {data.range.label} · {formatNumber(data.summary.errors)} errors · newest{" "}
            {data.summary.newestAt ? formatClock(data.summary.newestAt) : "—"} · sanitized structured records only
          </>
        }
        filters={<TimeRangeSelector value={rangeKey} onChange={setRangeKey} />}
      />

      <div className="grid gap-2.5 xl:grid-cols-2">
        <ChartCard title="Volume by severity" description={`${formatNumber(data.summary.total)} entries in range`} tooltip="Entries per severity level. Severity describes the record, not the health of a component." status={status} skeletonRows={4}>
          <DistributionChart data={data.charts.severities} height={180} valueLabel="entries" emptyTitle="No entries in range" />
        </ChartCard>
        <ChartCard title="Volume by source" description="Which component produced the entry" tooltip="Each source maps to a component and category, so a source can never be silently re-labelled." status={status} skeletonRows={4}>
          <DistributionChart data={data.charts.sources} variant="bars" height={180} valueLabel="entries" emptyTitle="No entries in range" />
        </ChartCard>
      </div>

      <LogTable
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
        onSelect={(log) => setSelectedId(log.id)}
        status={status}
      />

      <LogDetail detail={detail} onClose={() => setSelectedId(null)} />
    </div>
  );
}