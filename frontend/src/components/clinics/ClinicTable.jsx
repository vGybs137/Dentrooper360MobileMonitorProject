import { Link } from "@tanstack/react-router";
import { ArrowUpRight } from "lucide-react";
import { ChartCard } from "@/components/monitoring/ChartCard";
import { DataTable } from "@/components/monitoring/DataTable";
import { FilterSelect } from "@/components/monitoring/FilterSelect";
import { StatusBadge } from "@/components/monitoring/StatusBadge";
import { LICENSE_STATUS_LABEL } from "@/lib/monitoring/contracts";
import { formatAge, formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";

const COLUMNS = [
  {
    key: "name",
    header: "Clinic",
    render: (row) => (
      <span className="block min-w-0">
        <span className="block truncate font-medium">{row.name}</span>
        <span className="block truncate font-mono text-[10px] text-muted-foreground">{row.code} · {row.region}</span>
      </span>
    ),
    sortValue: (row) => row.name,
  },
  { key: "health", header: "Health", render: (row) => <StatusBadge state={row.health} />, sortValue: (row) => row.health },
  { key: "serviceLabel", header: "Service", render: (row) => <span className="block max-w-[140px] truncate font-mono text-[10.5px] text-muted-foreground">{row.serviceLabel}</span> },
  {
    key: "coreConnectivity",
    header: "Core",
    render: (row) =>
      row.coreConnectivity === null ? (
        <span className="text-[11px] text-muted-foreground">—</span>
      ) : (
        <span className={cn("inline-flex items-center gap-1 text-[11px]", row.coreConnectivity ? "text-success" : "text-danger")}>
          <span className={cn("h-1.5 w-1.5 rounded-full", row.coreConnectivity ? "bg-success" : "bg-danger")} aria-hidden="true" />
          {row.coreConnectivity ? "ok" : "down"}
        </span>
      ),
    sortable: false,
  },
  {
    key: "lastSyncAt",
    header: "Last Core sync",
    align: "right",
    render: (row) => <span className="tnum whitespace-nowrap">{row.lastSyncAgeMs === null ? "never" : formatAge(row.lastSyncAgeMs)}</span>,
    sortValue: (row) => row.lastSyncAgeMs ?? Number.MAX_SAFE_INTEGER,
  },
  {
    key: "lastMobileSyncAt",
    header: "Last mobile",
    align: "right",
    render: (row) => <span className="tnum whitespace-nowrap">{row.lastMobileSyncAgeMs === null ? "—" : formatAge(row.lastMobileSyncAgeMs)}</span>,
    sortValue: (row) => row.lastMobileSyncAgeMs ?? Number.MAX_SAFE_INTEGER,
  },
  { key: "devices", header: "Devices", align: "right", render: (row) => <span className="tnum">{formatNumber(row.devices)}</span>, sortValue: (row) => row.devices },
  { key: "validSessions", header: "Sessions", align: "right", render: (row) => <span className="tnum">{formatNumber(row.validSessions)}</span>, sortValue: (row) => row.validSessions },
  {
    key: "pending",
    header: "Pending",
    align: "right",
    render: (row) => <span className="tnum">{formatNumber(row.pending)}</span>,
    sortValue: (row) => row.pending,
  },
  {
    key: "recentErrors",
    header: "Errors",
    align: "right",
    render: (row) => <span className={cn("tnum", row.recentErrors > 0 && "text-danger")}>{formatNumber(row.recentErrors)}</span>,
    sortValue: (row) => row.recentErrors,
  },
  {
    key: "licenseStatus",
    header: "License",
    render: (row) => <span className="whitespace-nowrap text-[11px]">{LICENSE_STATUS_LABEL[row.licenseStatus] ?? row.licenseStatus}</span>,
    sortValue: (row) => row.licenseStatus,
  },
  {
    key: "open",
    header: "",
    sortable: false,
    render: (row) => (
      <Link
        to="/clinics/$customerId"
        params={{ customerId: row.id }}
        aria-label={`Open ${row.name}`}
        className="inline-flex items-center gap-1 rounded px-1 py-0.5 text-[11px] font-medium text-primary hover:bg-accent"
      >
        Open <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
      </Link>
    ),
  },
];

/** Clinic inventory. */
export function ClinicTable({ data, filters, onFilterChange, sort, onSortChange, page, onPageChange, status = "ready" }) {
  return (
    <ChartCard
      title="Clinic inventory"
      description="Every customer tenant with its operational posture"
      tooltip="Health rolls up service reachability, Core connectivity, synchronization freshness, queue depth, licensing and security activity. Unknown is never treated as healthy."
      status={status}
      skeletonRows={6}
      bodyClassName="px-4 pb-3 pt-3"
    >
      <div className="mb-2 flex flex-wrap items-center gap-1.5">
        <FilterSelect label="Health" value={filters.health} onChange={(value) => onFilterChange({ health: value })} options={data.facets.health} allLabel="Any health" className="w-[150px]" />
        <FilterSelect label="License" value={filters.license} onChange={(value) => onFilterChange({ license: value })} options={data.facets.licenses} allLabel="Any license" className="w-[150px]" />
        <FilterSelect label="Region" value={filters.region} onChange={(value) => onFilterChange({ region: value })} options={data.facets.regions} allLabel="Any region" className="w-[170px]" />
      </div>

      <DataTable
        manual
        searchable
        searchPlaceholder="Search clinics"
        searchValue={filters.search ?? ""}
        onSearchChange={(value) => onFilterChange({ search: value })}
        columns={COLUMNS}
        rows={data.clinics.items}
        total={data.clinics.total}
        page={page}
        pageCount={data.clinics.pageCount}
        pageSize={data.clinics.pageSize}
        onPageChange={onPageChange}
        sort={sort}
        onSortChange={onSortChange}
        emptyTitle="No clinics"
        emptyDescription="No clinic matches these filters."
        footer={<span>{formatNumber(data.clinics.total)} clinics</span>}
      />
    </ChartCard>
  );
}