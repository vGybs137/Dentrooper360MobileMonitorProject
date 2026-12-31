import { ChartCard } from "@/components/monitoring/ChartCard";
import { DataTable } from "@/components/monitoring/DataTable";
import { FilterSelect } from "@/components/monitoring/FilterSelect";
import { SyncStatusBadge } from "@/components/sync/SyncStatusBadge";
import { SYNC_DIRECTION_LABEL, entityLabel } from "@/lib/monitoring/contracts";
import { formatClock, formatDateTime, formatDuration, formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";

const COLUMNS = [
  {
    key: "startedAt",
    header: "Started",
    render: (row) => (
      <span className="tnum whitespace-nowrap font-mono text-[11px] text-muted-foreground" title={formatDateTime(row.startedAt)}>
        {formatClock(row.startedAt)}
      </span>
    ),
    sortValue: (row) => row.startedAt,
  },
  {
    key: "syncRunId",
    header: "Run",
    render: (row) => <span className="block max-w-[130px] truncate font-mono text-[10.5px]">{row.syncRunId ?? row.id}</span>,
    sortValue: (row) => row.syncRunId ?? row.id,
  },
  { key: "clinic", header: "Clinic", render: (row) => <span className="block max-w-[150px] truncate">{row.clinicName}</span> },
  {
    key: "direction",
    header: "Direction",
    render: (row) => <span className="whitespace-nowrap text-[11px]">{SYNC_DIRECTION_LABEL[row.direction] ?? row.direction}</span>,
    sortValue: (row) => row.direction,
  },
  { key: "status", header: "Status", render: (row) => <SyncStatusBadge status={row.status} />, sortValue: (row) => row.status },
  {
    key: "recordCount",
    header: "Records",
    align: "right",
    render: (row) => <span className="tnum">{formatNumber(row.recordCount)}</span>,
    sortValue: (row) => row.recordCount,
  },
  {
    key: "failedCount",
    header: "Failed",
    align: "right",
    render: (row) => <span className={cn("tnum", row.failedCount > 0 && "text-danger")}>{formatNumber(row.failedCount)}</span>,
    sortValue: (row) => row.failedCount,
  },
  {
    key: "durationMs",
    header: "Duration",
    align: "right",
    render: (row) => <span className="tnum whitespace-nowrap">{formatDuration(row.durationMs)}</span>,
    sortValue: (row) => row.durationMs ?? Number.MAX_SAFE_INTEGER,
  },
  {
    key: "errorCode",
    header: "Code",
    render: (row) => <span className="whitespace-nowrap font-mono text-[10.5px] text-muted-foreground">{row.errorCode ?? "—"}</span>,
  },
];

/** Execution history with server-shaped filtering, sorting and pagination. */
export function SyncExecutionTable({ data, filters, onFilterChange, sort, onSortChange, page, onPageChange, onSelect, status = "ready" }) {
  const rows = data.executions.items.map((execution) => ({
    ...execution,
    clinicName: data.clinics.find((clinic) => clinic.id === execution.customerId)?.name ?? execution.customerId,
  }));

  return (
    <ChartCard
      title="Synchronization history"
      description="Individual executions from the bounded execution buffer"
      tooltip="Filter by clinic, direction, status, entity type, error code or batch. Select a run for its full result, per-entity breakdown and correlation IDs."
      status={status}
      skeletonRows={6}
      bodyClassName="px-4 pb-3 pt-3"
    >
      <div className="mb-2 flex flex-wrap items-center gap-1.5">
        <FilterSelect
          label="Direction"
          value={filters.direction}
          onChange={(value) => onFilterChange({ direction: value })}
          options={data.facets.directions.map((entry) => ({ value: entry.key, label: entry.label, count: entry.count }))}
          allLabel="Any direction"
          className="w-[160px]"
        />
        <FilterSelect
          label="Status"
          value={filters.status}
          onChange={(value) => onFilterChange({ status: value })}
          options={data.facets.statuses.map((entry) => ({ value: entry.value, label: entry.label, count: entry.count }))}
          allLabel="Any status"
          className="w-[150px]"
        />
        <FilterSelect
          label="Entity type"
          value={filters.entityType}
          onChange={(value) => onFilterChange({ entityType: value })}
          options={data.facets.entities.map((entry) => ({ value: entry.value, label: entityLabel(entry.value) }))}
          allLabel="Any entity"
          className="w-[170px]"
        />
        <FilterSelect
          label="Error code"
          value={filters.errorCode}
          onChange={(value) => onFilterChange({ errorCode: value })}
          options={data.facets.errorCodes.map((entry) => ({ value: entry.value, label: entry.value, count: entry.count }))}
          allLabel="Any error code"
          className="w-[160px]"
        />
        {filters.batchId ? (
          <button
            type="button"
            onClick={() => onFilterChange({ batchId: null })}
            className="inline-flex h-7 items-center gap-1 rounded border border-primary/40 bg-primary/10 px-2 text-[11px] font-medium text-primary"
          >
            Batch {filters.batchId} · clear
          </button>
        ) : null}
      </div>

      <DataTable
        manual
        searchable
        searchPlaceholder="Search runs, batches, codes"
        searchValue={filters.search ?? ""}
        onSearchChange={(value) => onFilterChange({ search: value })}
        columns={COLUMNS}
        rows={rows}
        total={data.executions.total}
        page={page}
        pageCount={data.executions.pageCount}
        pageSize={data.executions.pageSize}
        onPageChange={onPageChange}
        sort={sort}
        onSortChange={onSortChange}
        onRowSelect={onSelect}
        emptyTitle="No executions"
        emptyDescription="No synchronization executions match these filters in the selected range."
        footer={<span>{formatNumber(data.executions.total)} executions in range</span>}
      />
    </ChartCard>
  );
}