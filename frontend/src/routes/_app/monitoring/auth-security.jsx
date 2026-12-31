import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { DEFAULT_RANGE } from "@/lib/monitoring/contracts";
import { relatedAuthRecords } from "@/lib/monitoring/views/auth";
import { useMonitoring } from "@/context/MonitoringProvider";
import { useMonitoringQuery } from "@/hooks/useMonitoringQuery";
import { PageHeader } from "@/components/layout/PageHeader";
import { ClinicFilter } from "@/components/monitoring/ClinicFilter";
import { TimeRangeSelector } from "@/components/monitoring/TimeRangeSelector";
import { KpiGrid } from "@/components/overview/KpiGrid";
import { ErrorState, LoadingSkeleton, SimulatedBadge, StaleIndicator } from "@/components/monitoring/StateBlocks";
import { AuthCharts } from "@/components/security/AuthCharts";
import { AuthAuditTable } from "@/components/security/AuthAuditTable";
import { AuthClinicsCard } from "@/components/security/AuthClinicsCard";
import { AuthEventDetail } from "@/components/security/AuthEventDetail";
import { DISPLAY_TIME_ZONE, formatClock, formatDateTime, formatNumber } from "@/lib/format";

export const Route = createFileRoute("/_app/monitoring/auth-security")({
  validateSearch: (search) => ({ clinic: search.clinic ?? undefined }),
  component: AuthSecurityPage,
  head: () => ({ meta: [{ title: "Authentication & Security · Dentrooper 360" }] }),
});

const EMPTY_FILTERS = {
  eventType: null,
  outcome: null,
  category: null,
  providerId: null,
  accountId: null,
  deviceId: null,
  sessionId: null,
  search: "",
};

function AuthSecurityPage() {
  const { provider, snapshot } = useMonitoring();
  const search = Route.useSearch();
  const [rangeKey, setRangeKey] = useState(DEFAULT_RANGE);
  const [customerId, setCustomerId] = useState(search.clinic ?? null);
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [sort, setSort] = useState({ key: "occurredAt", dir: "desc" });
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState(null);

  const { data, isLoading, isError, error, refetch } = useMonitoringQuery(
    ["auth-security", rangeKey, customerId, filters, sort, page],
    ({ staleAfterMs }) => provider.getAuthAudit({ rangeKey, customerId, filters, sort, page, pageSize: 25, staleAfterMs }),
  );

  const related = useMemo(() => (selected ? relatedAuthRecords(snapshot, selected, 8) : []), [selected, snapshot]);

  const updateFilters = (patch) => {
    setFilters((current) => ({ ...current, ...patch }));
    setPage(1);
  };

  if (isError) {
    return (
      <div className="rounded-md border border-border bg-card">
        <ErrorState message={error?.message ?? "The authentication audit could not be loaded."} onRetry={refetch} />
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
        title="Authentication & Security"
        description="Audit-derived visibility over sign-ins, token refreshes, device pairing, clinic context changes and authorization denials across the estate."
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
            {formatNumber(data.coverage.records)} audit records buffered · updated {formatClock(data.telemetry.lastTelemetryAt)} {DISPLAY_TIME_ZONE}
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

      <AuthCharts data={data} status={status} />

      <AuthAuditTable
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
        onSelect={(record) => setSelected(record)}
        status={status}
      />

      <AuthClinicsCard clinics={data.clinics} status={status} />

      <AuthEventDetail
        record={selected}
        related={related}
        clinics={data.clinicsForFilter}
        onClose={() => setSelected(null)}
        onSelectRelated={(record) => setSelected(record)}
      />
    </div>
  );
}