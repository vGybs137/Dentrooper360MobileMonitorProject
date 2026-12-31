import { ChartCard } from "@/components/monitoring/ChartCard";
import { DataTable } from "@/components/monitoring/DataTable";
import { FilterSelect } from "@/components/monitoring/FilterSelect";
import { SeverityBadge } from "@/components/monitoring/SeverityBadge";
import { formatDateTime, formatDuration, formatNumber } from "@/lib/format";

const COLUMNS = [
  { key: "severity", header: "Severity", render: (row) => <SeverityBadge severity={row.severity} /> },
  {
    key: "title",
    header: "Incident",
    render: (row) => (
      <span className="block min-w-0">
        <span className="block truncate text-[11.5px] font-medium text-foreground">{row.title}</span>
        <span className="block max-w-[320px] truncate text-[10.5px] text-muted-foreground">{row.summary}</span>
      </span>
    ),
    sortValue: (row) => row.title,
  },
  { key: "component", header: "Component", render: (row) => <span className="whitespace-nowrap text-[11px] text-muted-foreground">{row.componentLabel}</span> },
  { key: "status", header: "Status", render: (row) => <span className="whitespace-nowrap text-[11px] text-muted-foreground">{row.statusLabel}</span> },
  {
    key: "startedAt",
    header: "Detected",
    render: (row) => <span className="tnum whitespace-nowrap font-mono text-[10.5px] text-muted-foreground">{formatDateTime(row.startedAt)}</span>,
    sortValue: (row) => row.startedAt,
  },
  { key: "durationMs", header: "Duration", align: "right", render: (row) => <span className="tnum whitespace-nowrap">{formatDuration(row.durationMs)}</span>, sortValue: (row) => row.durationMs },
  { key: "eventCount", header: "Events", align: "right", render: (row) => <span className="tnum">{formatNumber(row.eventCount)}</span> },
];

/** Detected incidents list. Read-only: no assignment, acknowledgement or resolution actions. */
export function IncidentTable({ data, filters, onFilterChange, sort, onSortChange, page, onPageChange, onSelect, status = "ready" }) {
  return (
    <ChartCard
      title="Detected incidents"
      description="Raised automatically when a monitored component leaves its healthy state · select an incident for its signal and timeline"
      tooltip="Incidents are opened by component health transitions and resolved when the component returns to healthy. Detection only: no assignment or resolution workflow exists."
      status={status}
      skeletonRows={6}
      bodyClassName="px-4 pb-3 pt-3"
    >
      <div className="mb-2 flex flex-wrap items-center gap-1.5">
        <FilterSelect label="Status" value={filters.status} onChange={(value) => onFilterChange({ status: value })} options={data.facets.status} allLabel="All statuses" className="w-[150px]" />
        <FilterSelect label="Severity" value={filters.severity} onChange={(value) => onFilterChange({ severity: value })} options={data.facets.severity} allLabel="Any severity" className="w-[150px]" />
        <FilterSelect label="Component" value={filters.component} onChange={(value) => onFilterChange({ component: value })} options={data.facets.component} allLabel="All components" className="w-[170px]" />
      </div>
      <DataTable
        columns={COLUMNS}
        rows={data.incidents.items}
        getRowId={(row) => row.id}
        manual
        total={data.incidents.total}
        pageCount={data.incidents.pageCount}
        page={page}
        onPageChange={onPageChange}
        sort={sort}
        onSortChange={onSortChange}
        searchValue={filters.search ?? ""}
        onSearchChange={(value) => onFilterChange({ search: value })}
        searchable
        searchPlaceholder="Search incidents"
        onRowSelect={onSelect}
        emptyTitle="No incidents in this scope"
        emptyDescription="No detected incident matches these filters."
      />
    </ChartCard>
  );
}