import { ChartCard } from "@/components/monitoring/ChartCard";
import { DataTable } from "@/components/monitoring/DataTable";
import { FilterSelect } from "@/components/monitoring/FilterSelect";
import { StatusBadge, StatusDot } from "@/components/monitoring/StatusBadge";
import { HEALTH, LICENSE_STATUS, LICENSE_STATUS_LABEL } from "@/lib/monitoring/contracts";
import { formatAge, formatDuration, formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";

const LICENSE_STYLES = {
  [LICENSE_STATUS.VALID]: "text-success",
  [LICENSE_STATUS.EXPIRING]: "text-warning",
  [LICENSE_STATUS.INVALID]: "text-danger",
  [LICENSE_STATUS.UNVERIFIED]: "text-muted-foreground",
};

function Connectivity({ ok }) {
  if (ok === null || ok === undefined) return <span className="text-[11px] text-muted-foreground">—</span>;
  return (
    <span className="inline-flex items-center gap-1 text-[11px]" title={ok ? "Reachable" : "Not reachable"}>
      <span className={cn("h-1.5 w-1.5 rounded-full", ok ? "bg-success" : "bg-danger")} aria-hidden="true" />
      {ok ? "ok" : "down"}
    </span>
  );
}

const COLUMNS = [
  {
    key: "hostname",
    header: "Instance",
    render: (row) => (
      <span className="block min-w-0">
        <span className="block truncate font-medium">{row.hostname}</span>
        <span className="block truncate font-mono text-[10px] text-muted-foreground">{row.id}</span>
      </span>
    ),
    sortValue: (row) => row.hostname,
  },
  { key: "version", header: "Version", render: (row) => <span className="tnum whitespace-nowrap text-[11px]">v{row.version}</span>, sortValue: (row) => row.version },
  { key: "state", header: "Health", render: (row) => <StatusBadge state={row.state} />, sortValue: (row) => row.state },
  {
    key: "lastHeartbeatAt",
    header: "Heartbeat",
    align: "right",
    render: (row) => <span className={cn("tnum whitespace-nowrap", row.heartbeatAgeMs > 300_000 && "text-danger")}>{row.heartbeatAgeMs === null ? "never" : formatAge(row.heartbeatAgeMs)}</span>,
    sortValue: (row) => row.heartbeatAgeMs ?? Number.MAX_SAFE_INTEGER,
  },
  {
    key: "uptimeMs",
    header: "Uptime",
    align: "right",
    render: (row) => <span className="tnum whitespace-nowrap">{formatDuration(row.uptimeMs)}</span>,
    sortValue: (row) => row.uptimeMs,
  },
  {
    key: "clinicCount",
    header: "Clinics",
    align: "right",
    render: (row) => <span className="tnum">{formatNumber(row.clinicCount)}</span>,
    sortValue: (row) => row.clinicCount,
  },
  { key: "coreConnectivity", header: "Core", render: (row) => <Connectivity ok={row.coreConnectivity} />, sortable: false },
  { key: "apiConnectivity", header: "API", render: (row) => <Connectivity ok={row.apiConnectivity} />, sortable: false },
  {
    key: "lastSyncAt",
    header: "Last sync",
    align: "right",
    render: (row) => <span className="tnum whitespace-nowrap">{row.lastSyncAgeMs === null ? "never" : formatAge(row.lastSyncAgeMs)}</span>,
    sortValue: (row) => row.lastSyncAgeMs ?? Number.MAX_SAFE_INTEGER,
  },
  { key: "currentActivity", header: "Activity", render: (row) => <span className="whitespace-nowrap text-[11px] text-muted-foreground">{row.currentActivity}</span> },
  {
    key: "licenseStatus",
    header: "License",
    render: (row) => (
      <span className={cn("inline-flex items-center gap-1 whitespace-nowrap text-[11px]", LICENSE_STYLES[row.licenseStatus])}>
        {row.licenseStatus === LICENSE_STATUS.INVALID ? <StatusDot state={HEALTH.UNHEALTHY} /> : null}
        {LICENSE_STATUS_LABEL[row.licenseStatus] ?? row.licenseStatus}
      </span>
    ),
    sortValue: (row) => row.licenseStatus,
  },
];

/** Service inventory with search, filtering, sorting and drill-down. */
export function ServiceTable({ data, filters, onFilterChange, sort, onSortChange, page, onPageChange, onSelect, status = "ready" }) {
  return (
    <ChartCard
      title="Service inventory"
      description="Every Windows synchronization installation in scope"
      tooltip="One installation can manage several clinics. A missed heartbeat means the service is not reporting, not necessarily stopped."
      status={status}
      skeletonRows={6}
      bodyClassName="px-4 pb-3 pt-3"
    >
      <div className="mb-2 flex flex-wrap items-center gap-1.5">
        <FilterSelect
          label="Health"
          value={filters.state}
          onChange={(value) => onFilterChange({ state: value })}
          options={data.facets.states}
          allLabel="Any health"
          className="w-[150px]"
        />
        <FilterSelect
          label="License"
          value={filters.license}
          onChange={(value) => onFilterChange({ license: value })}
          options={data.facets.licenses}
          allLabel="Any license"
          className="w-[150px]"
        />
        <FilterSelect
          label="Connectivity"
          value={filters.connectivity}
          onChange={(value) => onFilterChange({ connectivity: value })}
          options={[
            { value: "core", label: "Core reachable" },
            { value: "api", label: "API reachable" },
          ]}
          allLabel="Any connectivity"
          className="w-[160px]"
        />
        <FilterSelect
          label="Version"
          value={filters.version}
          onChange={(value) => onFilterChange({ version: value })}
          options={data.facets.versions}
          allLabel="Any version"
          className="w-[140px]"
        />
      </div>

      <DataTable
        manual
        searchable
        searchPlaceholder="Search instances or clinics"
        searchValue={filters.search ?? ""}
        onSearchChange={(value) => onFilterChange({ search: value })}
        columns={COLUMNS}
        rows={data.services.items}
        total={data.services.total}
        page={page}
        pageCount={data.services.pageCount}
        pageSize={data.services.pageSize}
        onPageChange={onPageChange}
        sort={sort}
        onSortChange={onSortChange}
        onRowSelect={onSelect}
        emptyTitle="No service instances"
        emptyDescription="No installation matches these filters."
        footer={<span>{formatNumber(data.services.total)} instances</span>}
      />
    </ChartCard>
  );
}