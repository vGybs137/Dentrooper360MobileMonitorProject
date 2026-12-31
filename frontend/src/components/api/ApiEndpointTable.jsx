import { ChartCard } from "@/components/monitoring/ChartCard";
import { DataTable } from "@/components/monitoring/DataTable";
import { FilterSelect } from "@/components/monitoring/FilterSelect";
import { formatClock, formatDateTime, formatNumber, formatPercent } from "@/lib/format";

const COLUMNS = [
  {
    key: "route",
    header: "Endpoint",
    render: (row) => (
      <span className="flex min-w-0 items-center gap-1.5">
        <span className="rounded border border-border bg-muted/60 px-1 py-0.5 font-mono text-[10px] uppercase text-muted-foreground">{row.method}</span>
        <span className="block max-w-[230px] truncate font-mono text-[11px]" title={row.route}>
          {row.route}
        </span>
      </span>
    ),
    sortValue: (row) => row.route,
  },
  { key: "requests", header: "Requests", align: "right", render: (row) => <span className="tnum">{formatNumber(row.requests)}</span> },
  { key: "successRate", header: "Success", align: "right", render: (row) => <span className="tnum">{formatPercent(row.successRate, 1)}</span> },
  {
    key: "clientErrorRate",
    header: "4xx",
    align: "right",
    render: (row) => <span className={row.clientErrorRate > 5 ? "tnum text-warning" : "tnum text-muted-foreground"}>{formatPercent(row.clientErrorRate, 1)}</span>,
  },
  {
    key: "serverErrorRate",
    header: "5xx",
    align: "right",
    render: (row) => <span className={row.serverErrorRate > 2 ? "tnum text-danger" : "tnum text-muted-foreground"}>{formatPercent(row.serverErrorRate, 1)}</span>,
  },
  { key: "avgDurationMs", header: "Avg", align: "right", render: (row) => <span className="tnum">{formatNumber(row.avgDurationMs)} ms</span> },
  { key: "p50", header: "P50", align: "right", render: (row) => <span className="tnum">{formatNumber(row.p50)}</span> },
  { key: "p95", header: "P95", align: "right", render: (row) => <span className="tnum">{formatNumber(row.p95)}</span> },
  { key: "p99", header: "P99", align: "right", render: (row) => <span className="tnum">{formatNumber(row.p99)}</span> },
  {
    key: "lastRequestAt",
    header: "Last seen",
    render: (row) => (
      <span className="tnum font-mono text-[10.5px] text-muted-foreground" title={row.lastRequestAt ? formatDateTime(row.lastRequestAt) : ""}>
        {row.lastRequestAt ? formatClock(row.lastRequestAt) : "—"}
      </span>
    ),
  },
  {
    key: "lastErrorAt",
    header: "Last error",
    render: (row) => (
      <span className="tnum font-mono text-[10.5px] text-muted-foreground" title={row.lastErrorAt ? formatDateTime(row.lastErrorAt) : ""}>
        {row.lastErrorAt ? formatClock(row.lastErrorAt) : "—"}
      </span>
    ),
  },
];

/** Searchable, filterable endpoint explorer. */
export function ApiEndpointTable({ data, filters, onFilterChange, sort, onSortChange, page, onPageChange, onSelect, status = "ready" }) {
  return (
    <ChartCard
      title="Endpoint explorer"
      description="Normalized routes only · select an endpoint for its history and recent errors"
      tooltip="Every route is a template with no identifiers or query strings, so no request parameter can leak into monitoring."
      status={status}
      skeletonRows={6}
      bodyClassName="px-4 pb-3 pt-3"
    >
      <div className="mb-2 flex flex-wrap items-center gap-1.5">
        <FilterSelect label="Method" value={filters.method} onChange={(value) => onFilterChange({ method: value })} options={data.facets.methods} allLabel="All methods" className="w-[130px]" />
        <FilterSelect label="Category" value={filters.category} onChange={(value) => onFilterChange({ category: value })} options={data.facets.categories} allLabel="All categories" className="w-[150px]" />
        <FilterSelect
          label="Errors"
          value={filters.statusClass}
          onChange={(value) => onFilterChange({ statusClass: value })}
          options={[{ value: "server_error", label: "With 5xx responses" }]}
          allLabel="Any outcome"
          className="w-[170px]"
        />
      </div>
      <DataTable
        columns={COLUMNS}
        rows={data.endpoints.items}
        getRowId={(row) => row.key}
        manual
        total={data.endpoints.total}
        pageCount={data.endpoints.pageCount}
        page={page}
        onPageChange={onPageChange}
        sort={sort}
        onSortChange={onSortChange}
        searchValue={filters.search ?? ""}
        onSearchChange={(value) => onFilterChange({ search: value })}
        searchable
        searchPlaceholder="Search routes"
        onRowSelect={onSelect}
        emptyTitle="No endpoints match"
        emptyDescription="Clear the filters to see every observed endpoint."
      />
    </ChartCard>
  );
}