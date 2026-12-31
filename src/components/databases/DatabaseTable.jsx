import { ChartCard } from "@/components/monitoring/ChartCard";
import { DataTable } from "@/components/monitoring/DataTable";
import { FilterSelect } from "@/components/monitoring/FilterSelect";
import { StatusBadge } from "@/components/monitoring/StatusBadge";
import { DB_ENGINE_LABEL, MIGRATION_STATUS_LABEL } from "@/lib/monitoring/contracts";
import { formatClock, formatDateTime, formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";

const COLUMNS = [
  {
    key: "name",
    header: "Database",
    render: (row) => (
      <span className="block min-w-0">
        <span className="block truncate font-mono text-[11px] text-foreground" title={row.name}>
          {row.name}
        </span>
        <span className="block truncate text-[10px] text-muted-foreground">{DB_ENGINE_LABEL[row.engine]}</span>
      </span>
    ),
    sortValue: (row) => row.name,
  },
  { key: "customerId", header: "Clinic", render: (row) => <span className="block max-w-[110px] truncate font-mono text-[10.5px] text-muted-foreground">{row.customerId ?? "Shared"}</span> },
  {
    key: "connected",
    header: "Connectivity",
    render: (row) => (
      <span className={cn("inline-flex rounded border px-1.5 py-0.5 text-[10.5px] font-medium", row.connected ? "border-success/30 bg-success/10 text-success" : "border-danger/30 bg-danger/10 text-danger")}>
        {row.connected ? "Connected" : "Unreachable"}
      </span>
    ),
    sortValue: (row) => (row.connected ? 1 : 0),
  },
  {
    key: "lastCheckAt",
    header: "Last check",
    render: (row) => (
      <span className="tnum whitespace-nowrap font-mono text-[10.5px] text-muted-foreground" title={row.lastCheckAt ? formatDateTime(row.lastCheckAt) : ""}>
        {row.lastCheckAt ? formatClock(row.lastCheckAt) : "—"}
      </span>
    ),
  },
  {
    key: "lastSuccessAt",
    header: "Last success",
    render: (row) => (
      <span className="tnum whitespace-nowrap font-mono text-[10.5px] text-muted-foreground" title={row.lastSuccessAt ? formatDateTime(row.lastSuccessAt) : ""}>
        {row.lastSuccessAt ? formatClock(row.lastSuccessAt) : "—"}
      </span>
    ),
  },
  { key: "sizeGb", header: "Size", align: "right", render: (row) => <span className="tnum">{formatNumber(row.sizeGb)} GB</span> },
  { key: "latencyP95Ms", header: "Query P95", align: "right", render: (row) => <span className="tnum">{row.connected ? `${formatNumber(row.latencyP95Ms)} ms` : "—"}</span> },
  { key: "failedOperations", header: "Failed ops", align: "right", render: (row) => <span className={row.failedOperations > 4 ? "tnum text-danger" : "tnum"}>{formatNumber(row.failedOperations)}</span> },
  {
    key: "migrationStatus",
    header: "Migration",
    render: (row) => <span className="whitespace-nowrap text-[11px] text-muted-foreground">{MIGRATION_STATUS_LABEL[row.migrationStatus] ?? row.migrationStatus}</span>,
  },
  { key: "outboxPending", header: "Outbox", align: "right", render: (row) => <span className="tnum">{formatNumber(row.outboxPending)}</span> },
  { key: "state", header: "Health", render: (row) => <StatusBadge state={row.state} />, sortValue: (row) => row.state },
  {
    key: "unsupportedCount",
    header: "Unsupported",
    align: "right",
    render: (row) => <span className="tnum text-[10.5px] text-muted-foreground">{row.unsupportedCount}</span>,
  },
];

/** Customer-specific database inventory, engine-aware. */
export function DatabaseTable({ data, filters, onFilterChange, sort, onSortChange, page, onPageChange, onSelect, status = "ready" }) {
  return (
    <ChartCard
      title="Database inventory"
      description="Remote, Core and on-device layers · select a database for its detail"
      tooltip="Each engine reports a different set of metrics. The unsupported column counts metrics that engine cannot expose at all."
      status={status}
      skeletonRows={6}
      bodyClassName="px-4 pb-3 pt-3"
    >
      <div className="mb-2 flex flex-wrap items-center gap-1.5">
        <FilterSelect label="Engine" value={filters.engine} onChange={(value) => onFilterChange({ engine: value })} options={data.facets.engines} allLabel="All engines" className="w-[170px]" />
        <FilterSelect label="Health" value={filters.state} onChange={(value) => onFilterChange({ state: value })} options={data.facets.states} allLabel="All states" className="w-[140px]" />
        <FilterSelect label="Migration" value={filters.migration} onChange={(value) => onFilterChange({ migration: value })} options={data.facets.migrations} allLabel="Any migration" className="w-[150px]" />
        <FilterSelect
          label="Connectivity"
          value={filters.connectivity}
          onChange={(value) => onFilterChange({ connectivity: value })}
          options={[
            { value: "connected", label: "Connected" },
            { value: "disconnected", label: "Unreachable" },
          ]}
          allLabel="Any connectivity"
          className="w-[160px]"
        />
      </div>
      <DataTable
        columns={COLUMNS}
        rows={data.instances.items}
        getRowId={(row) => row.id}
        manual
        total={data.instances.total}
        pageCount={data.instances.pageCount}
        page={page}
        onPageChange={onPageChange}
        sort={sort}
        onSortChange={onSortChange}
        searchValue={filters.search ?? ""}
        onSearchChange={(value) => onFilterChange({ search: value })}
        searchable
        searchPlaceholder="Search databases"
        onRowSelect={onSelect}
        emptyTitle="No databases match"
        emptyDescription="Clear the filters to see every monitored database."
      />
    </ChartCard>
  );
}