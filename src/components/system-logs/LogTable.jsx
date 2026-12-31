import { ChartCard } from "@/components/monitoring/ChartCard";
import { DataTable } from "@/components/monitoring/DataTable";
import { FilterSelect } from "@/components/monitoring/FilterSelect";
import { SeverityBadge } from "@/components/monitoring/SeverityBadge";
import { LOG_SOURCE_LABEL, SEVERITY_LABEL } from "@/lib/monitoring/contracts";
import { formatClock, formatDateTime } from "@/lib/format";

const COLUMNS = [
  {
    key: "timestamp",
    header: "Time",
    render: (row) => (
      <span className="tnum whitespace-nowrap font-mono text-[11px] text-muted-foreground" title={formatDateTime(row.timestamp)}>
        {formatClock(row.timestamp)}
      </span>
    ),
    sortValue: (row) => row.timestamp,
  },
  { key: "severity", header: "Severity", render: (row) => <SeverityBadge severity={row.severity} />, sortValue: (row) => row.severity },
  {
    key: "source",
    header: "Source",
    render: (row) => <span className="whitespace-nowrap text-[11px] text-muted-foreground">{LOG_SOURCE_LABEL[row.source] ?? row.source}</span>,
    sortValue: (row) => row.source,
  },
  { key: "eventType", header: "Type", render: (row) => <span className="whitespace-nowrap font-mono text-[10.5px] text-muted-foreground">{row.eventType}</span> },
  { key: "message", header: "Message", render: (row) => <span className="block max-w-[320px] truncate text-[11.5px] text-foreground" title={row.message}>{row.message}</span> },
  { key: "customerId", header: "Clinic", render: (row) => <span className="block max-w-[110px] truncate font-mono text-[10.5px] text-muted-foreground">{row.customerId ?? "—"}</span> },
  { key: "deviceId", header: "Device", render: (row) => <span className="block max-w-[100px] truncate font-mono text-[10.5px] text-muted-foreground">{row.deviceId ?? "—"}</span> },
  { key: "correlationId", header: "Correlation", render: (row) => <span className="block max-w-[100px] truncate font-mono text-[10.5px] text-muted-foreground">{row.correlationId ?? "—"}</span> },
  { key: "errorCode", header: "Error", render: (row) => <span className="font-mono text-[10.5px] text-danger">{row.errorCode ?? "—"}</span> },
];

/** Historical structured log explorer. */
export function LogTable({ data, filters, onFilterChange, sort, onSortChange, page, onPageChange, onSelect, status = "ready" }) {
  return (
    <ChartCard
      title="Structured logs"
      description={`${data.summary.filtered} of ${data.summary.total} entries · select an entry for metadata and related records`}
      tooltip="Historical investigation surface. Entries are sanitized and reference the same underlying events as the live feed rather than duplicating them."
      status={status}
      skeletonRows={8}
      bodyClassName="px-4 pb-3 pt-3"
    >
      <div className="mb-2 flex flex-wrap items-center gap-1.5">
        <FilterSelect label="Severity" value={filters.severity} onChange={(value) => onFilterChange({ severity: value })} options={data.facets.severities} allLabel="All severities" className="w-[150px]" />
        <FilterSelect
          label="Source"
          value={filters.source}
          onChange={(value) => onFilterChange({ source: value })}
          options={data.facets.sources.map((entry) => ({ value: entry.value, label: LOG_SOURCE_LABEL[entry.value] ?? entry.value }))}
          allLabel="All sources"
          className="w-[190px]"
        />
        <FilterSelect label="Clinic" value={filters.clinic} onChange={(value) => onFilterChange({ clinic: value })} options={data.facets.clinics} allLabel="All clinics" className="w-[170px]" />
        <FilterSelect label="Error code" value={filters.errorCode} onChange={(value) => onFilterChange({ errorCode: value })} options={data.facets.errorCodes} allLabel="Any error code" className="w-[180px]" />
      </div>
      <DataTable
        columns={COLUMNS}
        rows={data.logs.items}
        manual
        total={data.logs.total}
        pageCount={data.logs.pageCount}
        page={page}
        onPageChange={onPageChange}
        sort={sort}
        onSortChange={onSortChange}
        searchValue={filters.search ?? ""}
        onSearchChange={(value) => onFilterChange({ search: value })}
        searchable
        searchPlaceholder="Search message, correlation or run ID"
        onRowSelect={onSelect}
        emptyTitle="No log entries"
        emptyDescription="No structured entries match the current filters in this window."
      />
      <p className="mt-2 text-[10.5px] leading-relaxed text-muted-foreground">
        The Windows service currently writes a local rolling file. Its exception text is not assumed safe for centralized collection; the structured contract is the target.
      </p>
    </ChartCard>
  );
}

export const SEVERITY_OPTIONS = Object.entries(SEVERITY_LABEL).map(([value, label]) => ({ value, label }));