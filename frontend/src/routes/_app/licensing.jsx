import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { DEFAULT_RANGE } from "@/lib/monitoring/contracts";
import { buildLicenseDetail } from "@/lib/monitoring/views/licensing";
import { useMonitoring } from "@/context/MonitoringProvider";
import { useMonitoringQuery } from "@/hooks/useMonitoringQuery";
import { PageHeader } from "@/components/layout/PageHeader";
import { ClinicFilter } from "@/components/monitoring/ClinicFilter";
import { TimeRangeSelector } from "@/components/monitoring/TimeRangeSelector";
import { KpiGrid } from "@/components/overview/KpiGrid";
import { ErrorState, LoadingSkeleton, SimulatedBadge, StaleIndicator } from "@/components/monitoring/StateBlocks";
import { LicenseCharts } from "@/components/licensing/LicenseCharts";
import { LicenseTable } from "@/components/licensing/LicenseTable";
import { LicenseDetail } from "@/components/licensing/LicenseDetail";
import { ChartCard } from "@/components/monitoring/ChartCard";
import { formatClock, formatNumber } from "@/lib/format";

export const Route = createFileRoute("/_app/licensing")({
  validateSearch: (search) => ({ clinic: search.clinic ?? undefined }),
  component: LicensingPage,
  head: () => ({ meta: [{ title: "Licensing · Dentrooper 360" }] }),
});

const EMPTY_FILTERS = { eligibility: null, reason: null, search: "" };

function LicensingPage() {
  const { provider, snapshot } = useMonitoring();
  const search = Route.useSearch();
  const [rangeKey, setRangeKey] = useState(DEFAULT_RANGE);
  const [customerId, setCustomerId] = useState(search.clinic ?? null);
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [sort, setSort] = useState({ key: "name", dir: "asc" });
  const [page, setPage] = useState(1);
  const [selectedClinic, setSelectedClinic] = useState(null);

  const { data, isLoading, isError, error, refetch } = useMonitoringQuery(
    ["licensing", rangeKey, customerId, filters, sort, page],
    ({ staleAfterMs }) => provider.getLicensingMonitor({ rangeKey, customerId, filters, sort, page, pageSize: 10, staleAfterMs }),
  );

  const detail = useMemo(() => (selectedClinic ? buildLicenseDetail(snapshot, selectedClinic, { rangeKey }) : null), [selectedClinic, snapshot, rangeKey]);

  if (isError) {
    return (
      <div className="rounded-md border border-border bg-card">
        <ErrorState message={error?.message ?? "Licensing monitoring could not be loaded."} onRetry={refetch} />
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
          {Array.from({ length: 7 }).map((_, index) => (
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
        title="Licensing"
        description="Centralized licensing visibility built on the eligibility information the Windows synchronization service already maintains. Read-only: no activation, renewal or billing actions."
        badges={
          <>
            <SimulatedBadge compact />
            {data.telemetry.stale ? <StaleIndicator label="Telemetry delayed" /> : null}
          </>
        }
        meta={
          <>
            {data.scope.customerName ?? "All clinics"} · {formatNumber(data.summary.eligible)} eligible · {formatNumber(data.summary.ineligible)} not eligible ·{" "}
            {formatNumber(data.summary.unknown)} unknown · updated {formatClock(data.telemetry.lastTelemetryAt)} · expiration data is not reported by the service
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

      <LicenseCharts data={data} status={status} />

      <div className="grid gap-2.5 xl:grid-cols-[1.6fr_1fr]">
        <LicenseTable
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
          onSelect={(clinic) => setSelectedClinic(clinic.customerId)}
          status={status}
        />

        <ChartCard
          title="Recent evaluations"
          description="Latest eligibility results reported by the services"
          tooltip="Evaluations are recorded by the Windows synchronization service. Failure reasons are sanitized and come from a closed allowlist."
          status={status}
          skeletonRows={6}
        >
          <ul className="space-y-1.5">
            {data.records.items.slice(0, 12).map((record) => (
              <li key={record.id} className="flex items-center justify-between gap-2 border-b border-border/60 pb-1.5 last:border-0">
                <span className="min-w-0">
                  <span className="block truncate text-[11.5px] text-foreground">{record.customerId}</span>
                  <span className="block truncate font-mono text-[10px] text-muted-foreground">{record.productId}</span>
                </span>
                <span className="text-right">
                  <span className={record.eligibility === "eligible" ? "block text-[11px] text-success" : "block text-[11px] text-danger"}>{record.eligibility}</span>
                  <span className="block font-mono text-[10px] text-muted-foreground">{formatClock(record.evaluatedAt)}</span>
                </span>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-[10.5px] leading-relaxed text-muted-foreground">
            License secrets, activation credentials and subscription billing information are never collected.
          </p>
        </ChartCard>
      </div>

      <LicenseDetail detail={detail} onClose={() => setSelectedClinic(null)} />
    </div>
  );
}