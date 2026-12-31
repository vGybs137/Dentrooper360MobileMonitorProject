import { ChartCard } from "@/components/monitoring/ChartCard";
import { DataTable } from "@/components/monitoring/DataTable";
import { FilterSelect } from "@/components/monitoring/FilterSelect";
import { classifyHttpStatus } from "@/lib/monitoring/api-metrics";
import { HTTP_CLASS } from "@/lib/monitoring/contracts";
import { formatClock, formatDateTime, formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";

const OUTCOME_STYLES = {
  [HTTP_CLASS.SUCCESS]: "border-success/30 bg-success/10 text-success",
  [HTTP_CLASS.REDIRECT]: "border-info/30 bg-info/10 text-info",
  [HTTP_CLASS.CLIENT_ERROR]: "border-warning/30 bg-warning/10 text-warning",
  [HTTP_CLASS.AUTHENTICATION]: "border-warning/30 bg-warning/10 text-warning",
  [HTTP_CLASS.AUTHORIZATION]: "border-violet/30 bg-violet/10 text-violet",
  [HTTP_CLASS.RATE_LIMITED]: "border-warning/30 bg-warning/10 text-warning",
  [HTTP_CLASS.SERVER_ERROR]: "border-danger/30 bg-danger/10 text-danger",
};

function StatusCell({ status }) {
  const outcome = classifyHttpStatus(status);
  return <span className={cn("tnum inline-flex rounded border px-1.5 py-0.5 text-[10.5px] font-medium", OUTCOME_STYLES[outcome])}>{status}</span>;
}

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
  { key: "id", header: "Request", render: (row) => <span className="block max-w-[96px] truncate font-mono text-[10.5px] text-muted-foreground" title={row.id}>{row.id}</span> },
  { key: "correlationId", header: "Correlation", render: (row) => <span className="block max-w-[96px] truncate font-mono text-[10.5px] text-muted-foreground" title={row.correlationId}>{row.correlationId}</span> },
  {
    key: "route",
    header: "Endpoint",
    render: (row) => (
      <span className="flex min-w-0 items-center gap-1.5">
        <span className="rounded border border-border bg-muted/60 px-1 py-0.5 font-mono text-[10px] uppercase text-muted-foreground">{row.method}</span>
        <span className="block max-w-[210px] truncate font-mono text-[11px]" title={row.route}>
          {row.route}
        </span>
      </span>
    ),
    sortValue: (row) => row.route,
  },
  { key: "status", header: "Status", render: (row) => <StatusCell status={row.status} />, sortValue: (row) => row.status },
  { key: "durationMs", header: "Duration", align: "right", render: (row) => <span className="tnum">{formatNumber(row.durationMs)} ms</span> },
  { key: "source", header: "Source", render: (row) => <span className="whitespace-nowrap text-[11px] text-muted-foreground">{row.source.replace(/_/g, " ")}</span> },
  { key: "customerId", header: "Clinic", render: (row) => <span className="block max-w-[110px] truncate font-mono text-[10.5px] text-muted-foreground">{row.customerId ?? "—"}</span> },
  { key: "instanceId", header: "Instance", render: (row) => <span className="font-mono text-[10.5px] text-muted-foreground">{row.instanceId}</span> },
  {
    key: "sizes",
    header: "Size",
    align: "right",
    sortable: false,
    render: (row) => (
      <span className="tnum whitespace-nowrap text-[10.5px] text-muted-foreground">
        {formatNumber(row.requestBytes)} → {formatNumber(row.responseBytes)} B
      </span>
    ),
  },
  { key: "errorCode", header: "Error", render: (row) => <span className="font-mono text-[10.5px] text-danger">{row.errorCode ?? "—"}</span> },
];

/** Paginated request inspection. Bodies, headers and credentials are never stored. */
export function ApiRequestTable({ data, filters, onFilterChange, requestPage, onPageChange, onSelect, status = "ready" }) {
  return (
    <ChartCard
      title="Request explorer"
      description="Recent sanitized requests · select a row for correlation and related events"
      tooltip="Only identifiers, normalized routes, status codes, durations and sizes are retained. Request and response bodies, headers and credentials are never captured."
      status={status}
      skeletonRows={6}
      bodyClassName="px-4 pb-3 pt-3"
    >
      <div className="mb-2 flex flex-wrap items-center gap-1.5">
        <FilterSelect label="Outcome" value={filters.outcome} onChange={(value) => onFilterChange({ outcome: value })} options={data.facets.outcomes} allLabel="All outcomes" className="w-[170px]" />
        <FilterSelect label="Source" value={filters.source} onChange={(value) => onFilterChange({ source: value })} options={data.facets.sources} allLabel="All sources" className="w-[160px]" />
        <FilterSelect label="Endpoint" value={filters.route} onChange={(value) => onFilterChange({ route: value })} options={data.facets.routes} allLabel="All endpoints" className="w-[230px]" />
        <FilterSelect
          label="Errors only"
          value={filters.errorsOnly ? "errors" : null}
          onChange={(value) => onFilterChange({ errorsOnly: Boolean(value) })}
          options={[{ value: "errors", label: "Errors only" }]}
          allLabel="Any status"
          className="w-[130px]"
        />
      </div>
      <DataTable
        columns={COLUMNS}
        rows={data.requests.items}
        manual
        total={data.requests.total}
        pageCount={data.requests.pageCount}
        page={requestPage}
        onPageChange={onPageChange}
        searchValue={filters.search ?? ""}
        onSearchChange={(value) => onFilterChange({ search: value })}
        searchable
        searchPlaceholder="Search request or correlation ID"
        onRowSelect={onSelect}
        emptyTitle="No requests in this window"
        emptyDescription="The request buffer holds the most recent samples; widen the range or clear filters."
      />
    </ChartCard>
  );
}