import { ChartCard } from "@/components/monitoring/ChartCard";
import { DataTable } from "@/components/monitoring/DataTable";
import { FilterSelect } from "@/components/monitoring/FilterSelect";
import { OUTBOX_STATUS_LABEL, entityLabel } from "@/lib/monitoring/contracts";
import { formatClock, formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";

const STATUS_STYLES = {
  pending: "border-warning/30 bg-warning/10 text-warning",
  processing: "border-info/30 bg-info/10 text-info",
  completed: "border-success/30 bg-success/10 text-success",
  conflict: "border-violet/30 bg-violet/10 text-violet",
  error: "border-danger/30 bg-danger/10 text-danger",
};

function StatusCell({ status }) {
  return (
    <span className={cn("inline-flex rounded border px-1.5 py-0.5 text-[10.5px] font-medium", STATUS_STYLES[status] ?? STATUS_STYLES.pending)}>
      {OUTBOX_STATUS_LABEL[status] ?? status}
    </span>
  );
}

const REMOTE_COLUMNS = [
  {
    key: "createdAt",
    header: "Created",
    render: (row) => (
      <span className="tnum whitespace-nowrap font-mono text-[11px] text-muted-foreground" title={formatDateTime(row.createdAt)}>
        {formatClock(row.createdAt)}
      </span>
    ),
    sortValue: (row) => row.createdAt,
  },
  { key: "id", header: "Record", render: (row) => <span className="block max-w-[110px] truncate font-mono text-[10.5px]">{row.id}</span> },
  { key: "entityType", header: "Entity", render: (row) => <span className="whitespace-nowrap">{entityLabel(row.entityType)}</span>, sortValue: (row) => row.entityType },
  { key: "operation", header: "Op", render: (row) => <span className="capitalize">{row.operation}</span>, sortValue: (row) => row.operation },
  { key: "status", header: "Status", render: (row) => <StatusCell status={row.status} />, sortValue: (row) => row.status },
  { key: "batchId", header: "Batch", render: (row) => <span className="block max-w-[100px] truncate font-mono text-[10.5px] text-muted-foreground">{row.batchId}</span>, sortValue: (row) => row.batchId },
  { key: "errorCode", header: "Error", render: (row) => <span className="whitespace-nowrap font-mono text-[10.5px] text-muted-foreground">{row.errorCode ?? "—"}</span> },
];

const CORE_COLUMNS = [
  {
    key: "createdAt",
    header: "Created",
    render: (row) => (
      <span className="tnum whitespace-nowrap font-mono text-[11px] text-muted-foreground" title={formatDateTime(row.createdAt)}>
        {formatClock(row.createdAt)}
      </span>
    ),
    sortValue: (row) => row.createdAt,
  },
  { key: "outboxId", header: "Outbox", render: (row) => <span className="block max-w-[110px] truncate font-mono text-[10.5px]">{row.outboxId}</span> },
  { key: "tableName", header: "Table", render: (row) => <span className="whitespace-nowrap">{entityLabel(row.tableName)}</span>, sortValue: (row) => row.tableName },
  { key: "operation", header: "Op", render: (row) => <span className="capitalize">{row.operation}</span>, sortValue: (row) => row.operation },
  { key: "status", header: "Status", render: (row) => <StatusCell status={row.status} />, sortValue: (row) => row.status },
  { key: "batchId", header: "Batch", render: (row) => <span className="block max-w-[100px] truncate font-mono text-[10.5px] text-muted-foreground">{row.batchId}</span>, sortValue: (row) => row.batchId },
  { key: "claimedAt", header: "Claimed", render: (row) => <span className="tnum whitespace-nowrap text-[11px]">{row.claimedAt ? formatClock(row.claimedAt) : "—"}</span> },
  { key: "completedAt", header: "Completed", render: (row) => <span className="tnum whitespace-nowrap text-[11px]">{row.completedAt ? formatClock(row.completedAt) : "—"}</span> },
];

const KINDS = [
  { key: "both", label: "Combined" },
  { key: "remote", label: "Remote outbox" },
  { key: "core", label: "Core outbox" },
];

/** Separate and combined queue views with their own status models. */
export function OutboxTables({
  data,
  kind,
  onKindChange,
  filters,
  onFilterChange,
  remoteSort,
  coreSort,
  onRemoteSortChange,
  onCoreSortChange,
  remotePage,
  corePage,
  onRemotePageChange,
  onCorePageChange,
  onSelect,
  status = "ready",
}) {
  const statusOptions = kind === "core" ? data.facets.coreStatuses : data.facets.remoteStatuses;

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center gap-2">
        <div role="group" aria-label="Outbox view" className="inline-flex items-center rounded border border-border bg-card p-0.5">
          {KINDS.map((item) => (
            <button
              key={item.key}
              type="button"
              aria-pressed={kind === item.key}
              onClick={() => onKindChange(item.key)}
              className={cn(
                "h-6 rounded-[3px] px-2.5 text-[11px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring",
                kind === item.key ? "bg-secondary text-foreground" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {item.label}
            </button>
          ))}
        </div>

        {kind !== "both" ? (
          <FilterSelect
            label="Status"
            value={filters.status}
            onChange={(value) => onFilterChange({ status: value })}
            options={statusOptions}
            allLabel="Any status"
            className="w-[150px]"
          />
        ) : null}
        <FilterSelect
          label="Operation"
          value={filters.operation}
          onChange={(value) => onFilterChange({ operation: value })}
          options={data.facets.operations}
          allLabel="Any operation"
          className="w-[140px]"
        />
        <FilterSelect
          label="Entity type"
          value={filters.entityType}
          onChange={(value) => onFilterChange({ entityType: value })}
          options={data.facets.entities.map((entry) => ({ value: entry.value, label: entry.label }))}
          allLabel="Any entity"
          className="w-[170px]"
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

      {kind !== "core" ? (
        <ChartCard
          title="Remote mobile database outbox"
          description="Pending, processing, completed, conflict and error"
          tooltip="Records written by the mobile application and waiting for upload to the remote database. This outbox supports five statuses including conflict and error."
          status={status}
          skeletonRows={5}
          bodyClassName="px-4 pb-3 pt-3"
        >
          <DataTable
            manual
            searchable
            searchPlaceholder="Search records"
            searchValue={filters.search ?? ""}
            onSearchChange={(value) => onFilterChange({ search: value })}
            columns={REMOTE_COLUMNS}
            rows={data.tables.remote.items}
            total={data.tables.remote.total}
            page={remotePage}
            pageCount={data.tables.remote.pageCount}
            pageSize={data.tables.remote.pageSize}
            onPageChange={onRemotePageChange}
            sort={remoteSort}
            onSortChange={onRemoteSortChange}
            onRowSelect={(row) => onSelect({ kind: "remote", row })}
            emptyTitle="No remote outbox records"
            emptyDescription="No records match these filters. Queue totals above are aggregate counters, not sampled rows."
            footer={<span>{data.tables.remote.total} sampled rows</span>}
          />
        </ChartCard>
      ) : null}

      {kind !== "remote" ? (
        <ChartCard
          title="Core database outbox"
          description="Pending, processing and completed only"
          tooltip="Records waiting to be applied to the Core database. This outbox has no conflict or error status; a failure stays pending with an error message."
          status={status}
          skeletonRows={5}
          bodyClassName="px-4 pb-3 pt-3"
        >
          <DataTable
            manual
            searchable
            searchPlaceholder="Search records"
            searchValue={filters.search ?? ""}
            onSearchChange={(value) => onFilterChange({ search: value })}
            columns={CORE_COLUMNS}
            rows={data.tables.core.items}
            total={data.tables.core.total}
            page={corePage}
            pageCount={data.tables.core.pageCount}
            pageSize={data.tables.core.pageSize}
            onPageChange={onCorePageChange}
            sort={coreSort}
            onSortChange={onCoreSortChange}
            onRowSelect={(row) => onSelect({ kind: "core", row })}
            emptyTitle="No Core outbox records"
            emptyDescription="No records match these filters. Queue totals above are aggregate counters, not sampled rows."
            footer={<span>{data.tables.core.total} sampled rows</span>}
          />
        </ChartCard>
      ) : null}
    </div>
  );
}