import { ChartCard } from "@/components/monitoring/ChartCard";
import { DataTable } from "@/components/monitoring/DataTable";
import { FilterSelect } from "@/components/monitoring/FilterSelect";
import { StatusBadge } from "@/components/monitoring/StatusBadge";
import { DEVICE_REPORTING_LABEL } from "@/lib/monitoring/contracts";
import { formatAge, formatClock, formatDateTime, formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";

const COLUMNS = [
  {
    key: "id",
    header: "Device",
    render: (row) => (
      <span className="block min-w-0">
        <span className="block truncate text-[11.5px] text-foreground" title={row.name}>
          {row.name}
        </span>
        <span className="block truncate font-mono text-[10px] text-muted-foreground" title={row.id}>
          {row.id}
        </span>
      </span>
    ),
    sortValue: (row) => row.id,
  },
  {
    key: "clinicNames",
    header: "Clinics",
    render: (row) => (
      <span className="block max-w-[170px] truncate text-[11px] text-muted-foreground" title={row.clinicNames.join(", ")}>
        {row.clinicNames.join(", ")}
      </span>
    ),
    sortValue: (row) => row.clinicNames.join(", "),
  },
  { key: "platform", header: "Platform", render: (row) => <span className="whitespace-nowrap text-[11px]">{row.platform === "ios" ? "iOS" : "Android"}</span> },
  { key: "appVersion", header: "App", render: (row) => <span className="font-mono text-[10.5px] text-muted-foreground">{row.appVersion}</span> },
  { key: "osVersion", header: "OS", render: (row) => <span className="font-mono text-[10.5px] text-muted-foreground">{row.osVersion}</span> },
  {
    key: "pairedAt",
    header: "Paired",
    render: (row) => (
      <span className="tnum whitespace-nowrap font-mono text-[10.5px] text-muted-foreground" title={formatDateTime(row.pairedAt)}>
        {formatClock(row.pairedAt)}
      </span>
    ),
  },
  {
    key: "telemetryAgeMs",
    header: "Telemetry",
    render: (row) => (
      <span className="whitespace-nowrap text-[11px] text-muted-foreground" title={row.lastTelemetryAt ? formatDateTime(row.lastTelemetryAt) : ""}>
        {row.lastTelemetryAt ? formatAge(row.telemetryAgeMs) : "Never"}
      </span>
    ),
    sortValue: (row) => row.telemetryAgeMs ?? Number.MAX_SAFE_INTEGER,
  },
  {
    key: "syncAgeMs",
    header: "Last sync",
    render: (row) => (
      <span className={cn("whitespace-nowrap text-[11px]", row.syncDelayed ? "text-warning" : "text-muted-foreground")}>
        {row.lastSyncAt ? formatAge(row.syncAgeMs) : "Never"}
      </span>
    ),
    sortValue: (row) => row.syncAgeMs ?? Number.MAX_SAFE_INTEGER,
  },
  {
    key: "locked",
    header: "Lock",
    render: (row) => (
      <span className={cn("inline-flex rounded border px-1.5 py-0.5 text-[10.5px] font-medium", row.locked ? "border-danger/30 bg-danger/10 text-danger" : "border-border bg-muted/60 text-muted-foreground")}>
        {row.locked ? "Locked" : "Unlocked"}
      </span>
    ),
    sortValue: (row) => (row.locked ? 1 : 0),
  },
  { key: "sessionCount", header: "Sessions", align: "right", render: (row) => <span className="tnum">{row.sessionCount}</span> },
  { key: "runtimeErrors", header: "Errors", align: "right", render: (row) => <span className="tnum">{formatNumber(row.runtimeErrors)}</span> },
  { key: "reporting", header: "Reporting", render: (row) => <span className="whitespace-nowrap text-[11px] text-muted-foreground">{DEVICE_REPORTING_LABEL[row.reporting]}</span>, sortValue: (row) => row.reporting },
  { key: "state", header: "Health", render: (row) => <StatusBadge state={row.state} />, sortValue: (row) => row.state },
];

/** Centralized device inventory with clinic memberships and reporting freshness. */
export function DeviceTable({ data, filters, onFilterChange, sort, onSortChange, page, onPageChange, onSelect, status = "ready" }) {
  return (
    <ChartCard
      title="Device inventory"
      description="Pairing records, physical devices and clinic memberships are distinct"
      tooltip="Select a device for its memberships, pairing history, sessions, synchronization, local database and runtime errors."
      status={status}
      skeletonRows={6}
      bodyClassName="px-4 pb-3 pt-3"
    >
      <div className="mb-2 flex flex-wrap items-center gap-1.5">
        <FilterSelect label="Platform" value={filters.platform} onChange={(value) => onFilterChange({ platform: value })} options={data.facets.platforms} allLabel="All platforms" className="w-[140px]" />
        <FilterSelect label="Version" value={filters.version} onChange={(value) => onFilterChange({ version: value })} options={data.facets.versions} allLabel="All versions" className="w-[130px]" />
        <FilterSelect
          label="Lock"
          value={filters.lock}
          onChange={(value) => onFilterChange({ lock: value })}
          options={[
            { value: "locked", label: "Locked" },
            { value: "unlocked", label: "Unlocked" },
          ]}
          allLabel="Any lock state"
          className="w-[140px]"
        />
        <FilterSelect label="Reporting" value={filters.freshness} onChange={(value) => onFilterChange({ freshness: value })} options={data.facets.freshness} allLabel="Any freshness" className="w-[150px]" />
        <FilterSelect
          label="Sync"
          value={filters.sync}
          onChange={(value) => onFilterChange({ sync: value })}
          options={[
            { value: "current", label: "Current" },
            { value: "delayed", label: "Delayed" },
          ]}
          allLabel="Any sync state"
          className="w-[140px]"
        />
      </div>
      <DataTable
        columns={COLUMNS}
        rows={data.devices.items}
        getRowId={(row) => row.id}
        manual
        total={data.devices.total}
        pageCount={data.devices.pageCount}
        page={page}
        onPageChange={onPageChange}
        sort={sort}
        onSortChange={onSortChange}
        searchValue={filters.search ?? ""}
        onSearchChange={(value) => onFilterChange({ search: value })}
        searchable
        searchPlaceholder="Search devices"
        onRowSelect={onSelect}
        emptyTitle="No devices match"
        emptyDescription="Clear the filters to see the whole device estate."
      />
    </ChartCard>
  );
}