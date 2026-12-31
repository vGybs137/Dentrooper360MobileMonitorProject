import { ChartCard } from "@/components/monitoring/ChartCard";
import { DataTable } from "@/components/monitoring/DataTable";
import { FilterSelect } from "@/components/monitoring/FilterSelect";
import { SeverityBadge } from "@/components/monitoring/SeverityBadge";
import { MOBILE_ERROR_CATEGORY_LABEL } from "@/lib/monitoring/contracts";
import { formatClock, formatDateTime, formatNumber } from "@/lib/format";

const COLUMNS = [
  {
    key: "message",
    header: "Error group",
    render: (row) => (
      <span className="block min-w-0">
        <span className="block max-w-[260px] truncate text-[11.5px] text-foreground" title={row.message}>
          {row.message}
        </span>
        <span className="block truncate font-mono text-[10px] text-muted-foreground" title={row.id}>
          {row.id}
        </span>
      </span>
    ),
    sortValue: (row) => row.message,
  },
  { key: "category", header: "Category", render: (row) => <span className="whitespace-nowrap text-[11px] text-muted-foreground">{MOBILE_ERROR_CATEGORY_LABEL[row.category] ?? row.category}</span>, sortValue: (row) => row.category },
  { key: "severity", header: "Severity", render: (row) => <SeverityBadge severity={row.severity} />, sortValue: (row) => row.severity },
  { key: "occurrences", header: "Count", align: "right", render: (row) => <span className="tnum">{formatNumber(row.occurrences)}</span> },
  { key: "deviceCount", header: "Devices", align: "right", render: (row) => <span className="tnum">{formatNumber(row.deviceCount)}</span> },
  { key: "versionCount", header: "Versions", align: "right", render: (row) => <span className="tnum">{formatNumber(row.versionCount)}</span> },
  {
    key: "firstAt",
    header: "First seen",
    render: (row) => (
      <span className="tnum whitespace-nowrap font-mono text-[10.5px] text-muted-foreground" title={formatDateTime(row.firstAt)}>
        {formatClock(row.firstAt)}
      </span>
    ),
  },
  {
    key: "lastAt",
    header: "Last seen",
    render: (row) => (
      <span className="tnum whitespace-nowrap font-mono text-[10.5px] text-muted-foreground" title={formatDateTime(row.lastAt)}>
        {formatClock(row.lastAt)}
      </span>
    ),
  },
];

/** Recurring errors grouped by stable fingerprint, not one row per occurrence. */
export function MobileErrorTable({ data, filters, onFilterChange, sort, onSortChange, page, onPageChange, onSelect, status = "ready" }) {
  return (
    <ChartCard
      title="Error groups"
      description="Recurring errors grouped by stable fingerprint · select a group for devices and samples"
      tooltip="The fingerprint is built from the category and a normalized message, so identifiers and volatile text do not create duplicate groups."
      status={status}
      skeletonRows={6}
      bodyClassName="px-4 pb-3 pt-3"
    >
      <div className="mb-2 flex flex-wrap items-center gap-1.5">
        <FilterSelect label="Category" value={filters.category} onChange={(value) => onFilterChange({ category: value })} options={data.facets.categories} allLabel="All categories" className="w-[190px]" />
        <FilterSelect label="Platform" value={filters.platform} onChange={(value) => onFilterChange({ platform: value })} options={data.facets.platforms} allLabel="All platforms" className="w-[140px]" />
        <FilterSelect label="Version" value={filters.version} onChange={(value) => onFilterChange({ version: value })} options={data.facets.versions} allLabel="All versions" className="w-[140px]" />
      </div>
      <DataTable
        columns={COLUMNS}
        rows={data.errorGroups.items}
        getRowId={(row) => row.id}
        manual
        total={data.errorGroups.total}
        pageCount={data.errorGroups.pageCount}
        page={page}
        onPageChange={onPageChange}
        sort={sort}
        onSortChange={onSortChange}
        searchValue={filters.search ?? ""}
        onSearchChange={(value) => onFilterChange({ search: value })}
        searchable
        searchPlaceholder="Search messages or fingerprints"
        onRowSelect={onSelect}
        emptyTitle="No error groups"
        emptyDescription="No sanitized runtime errors were reported in this window."
      />
    </ChartCard>
  );
}