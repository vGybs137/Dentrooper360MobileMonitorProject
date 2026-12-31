import { DataTable } from "@/components/monitoring/DataTable";
import { StatusBadge } from "@/components/monitoring/StatusBadge";
import { SPAN_COMPONENT_LABEL, TRACE_STATUS, TRACE_STATUS_LABEL } from "@/lib/monitoring/contracts";
import { formatClock, formatDuration, formatNumber } from "@/lib/format";

const STATE_BY_TRACE = { [TRACE_STATUS.OK]: "healthy", [TRACE_STATUS.ERROR]: "unhealthy", [TRACE_STATUS.INCOMPLETE]: "degraded" };

export function TraceTable({ data, sort, onSortChange, page, onPageChange, onSelect, status }) {
  const columns = [
    {
      key: "traceId",
      header: "Trace",
      sortable: false,
      render: (row) => (
        <div className="min-w-0">
          <p className="font-mono text-[11px] text-muted-foreground">{row.traceId}</p>
          <p className="truncate text-[12px] text-foreground">{row.operation}</p>
        </div>
      ),
    },
    {
      key: "operation",
      header: "Origin",
      render: (row) => <span className="text-[11.5px] text-muted-foreground">{SPAN_COMPONENT_LABEL[row.originComponent] ?? row.originComponent}</span>,
    },
    {
      key: "spanCount",
      header: "Spans",
      align: "right",
      render: (row) => (
        <span className="tnum text-[11.5px] text-foreground">
          {formatNumber(row.spanCount)}
          {row.failedSpans > 0 ? <span className="ml-1 text-danger">· {row.failedSpans} failed</span> : null}
        </span>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (row) => <StatusBadge state={STATE_BY_TRACE[row.status] ?? "unknown"} label={TRACE_STATUS_LABEL[row.status]} />,
    },
    {
      key: "durationMs",
      header: "Duration",
      align: "right",
      render: (row) => <span className="tnum text-[11.5px] text-foreground">{formatDuration(row.durationMs)}</span>,
    },
    {
      key: "startedAt",
      header: "Started",
      align: "right",
      render: (row) => <span className="tnum text-[11px] text-muted-foreground">{formatClock(row.startedAt)}</span>,
    },
  ];

  return (
    <DataTable
      manual
      columns={columns}
      rows={data.traces.items}
      total={data.traces.total}
      page={page}
      pageCount={data.traces.pageCount}
      pageSize={data.traces.pageSize}
      onPageChange={onPageChange}
      sort={sort}
      onSortChange={onSortChange}
      onRowSelect={onSelect}
      getRowId={(row) => row.traceId}
      loading={status === "loading"}
      emptyTitle="No traces match these filters"
      emptyDescription="Widen the time range or clear a filter."
    />
  );
}