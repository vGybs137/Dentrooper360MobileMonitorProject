import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { buildDeviceDetail } from "@/lib/monitoring/views/devices";
import { useMonitoring } from "@/context/MonitoringProvider";
import { useMonitoringQuery } from "@/hooks/useMonitoringQuery";
import { PageHeader } from "@/components/layout/PageHeader";
import { ClinicFilter } from "@/components/monitoring/ClinicFilter";
import { KpiGrid } from "@/components/overview/KpiGrid";
import { ErrorState, LoadingSkeleton, SimulatedBadge } from "@/components/monitoring/StateBlocks";
import { DistributionChart } from "@/components/monitoring/DistributionChart";
import { ChartCard } from "@/components/monitoring/ChartCard";
import { DeviceTable } from "@/components/devices/DeviceTable";
import { DeviceDetail } from "@/components/devices/DeviceDetail";
import { formatNumber } from "@/lib/format";

export const Route = createFileRoute("/_app/devices/")({
  component: DevicesPage,
  head: () => ({ meta: [{ title: "Devices · Dentrooper 360" }] }),
});

const EMPTY_FILTERS = { clinic: null, platform: null, version: null, lock: null, freshness: null, sync: null, search: "" };

function DevicesPage() {
  const { provider, snapshot } = useMonitoring();
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [sort, setSort] = useState({ key: "lastTelemetryAt", dir: "desc" });
  const [page, setPage] = useState(1);
  const [selectedId, setSelectedId] = useState(null);

  const { data, isLoading, isError, error, refetch } = useMonitoringQuery(
    ["devices", filters, sort, page],
    ({ staleAfterMs }) => provider.getDevicesMonitor({ filters, sort, page, pageSize: 12, staleAfterMs }),
  );

  const detail = useMemo(() => (selectedId ? buildDeviceDetail(snapshot, selectedId, { rangeKey: "24h" }) : null), [selectedId, snapshot]);

  if (isError) {
    return (
      <div className="rounded-md border border-border bg-card">
        <ErrorState message={error?.message ?? "The device inventory could not be loaded."} onRetry={refetch} />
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
        title="Devices"
        description="Centralized device inventory integrated with clinics and security. Pairing records, physical devices and clinic memberships are counted separately, and monitoring stays read-only."
        badges={
          <>
            <SimulatedBadge compact />
            {data.telemetry.stale ? <span className="rounded border border-border bg-muted px-1.5 py-0.5 text-[10.5px] font-medium text-muted-foreground">Telemetry delayed</span> : null}
          </>
        }
        meta={
          <>
            {formatNumber(data.summary.devices)} devices · {formatNumber(data.summary.pairingRecords)} pairing records · {formatNumber(data.summary.locked)} locked · no remote
            device management, unlocking or session revocation
          </>
        }
        filters={<ClinicFilter value={filters.clinic} onChange={(value) => setFilters((current) => ({ ...current, clinic: value }))} clinics={snapshot.customers} />}
      />

      <KpiGrid kpis={data.kpis} />

      <div className="grid gap-2.5 xl:grid-cols-3">
        <ChartCard title="Devices by platform" description="iOS and Android" tooltip="Registered devices by operating system." status={status} skeletonRows={4}>
          <DistributionChart data={data.charts.platforms} height={170} valueLabel="devices" />
        </ChartCard>
        <ChartCard title="Reporting freshness" description="Reporting, delayed, silent" tooltip="Reporting freshness is separate from registration and from having a valid session." status={status} skeletonRows={4}>
          <DistributionChart data={data.charts.reporting} height={170} valueLabel="devices" />
        </ChartCard>
        <ChartCard title="Application versions" description="Version spread across devices" tooltip="An outdated version is visible but is not itself a fault." status={status} skeletonRows={4}>
          <DistributionChart data={data.charts.versions} variant="bars" height={170} valueLabel="devices" emptyTitle="No versions reported" />
        </ChartCard>
      </div>

      <DeviceTable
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
        onSelect={(device) => setSelectedId(device.id)}
        status={status}
      />

      <DeviceDetail detail={detail} onClose={() => setSelectedId(null)} />
    </div>
  );
}