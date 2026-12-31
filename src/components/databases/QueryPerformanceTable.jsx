import { DataTable } from "@/components/monitoring/DataTable";
import { DB_ENGINE_LABEL, QUERY_CATEGORY_LABEL } from "@/lib/monitoring/contracts";
import { formatAge, formatNumber } from "@/lib/format";

export function QueryPerformanceTable({ data, sort, onSortChange, page, onPageChange, status }) {
  const columns = [
    {
      key: "operation",
      header: "Normalized query",
      render: (row) => (
        <div className="min-w-0">
          <p className="truncate font-mono text-[11px] text-foreground">{row.operation}</p>
          <p className="text-[10.5px] text-muted-foreground">
            {row.fingerprint} · {row.table} · {QUERY_CATEGORY_LABEL[row.category] ?? row.category}
          </p>
        </div>
      ),
    },
    {
      key: "instanceName",
      header: "Instance",
      render: (row) => (
        <div className="min-w-0">
          <p className="truncate text-[11.5px] text-foreground">{row.instanceName}</p>
          <p className="text-[10.5px] text-muted-foreground">{DB_ENGINE_LABEL[row.engine] ?? row.engine}</p>
        </div>
      ),
    },
    {
      key: "executions",
      header: "Executions",
      align: "right",
      render: (row) => <span className="tnum text-[11.5px] text-foreground">{formatNumber(row.executions)}</span>,
    },
    {
      key: "avgDurationMs",
      header: "Average",
      align: "right",
      render: (row) => <span className="tnum text-[11.5px] text-foreground">{formatNumber(Math.round(row.avgDurationMs))} ms</span>,
    },
    {
      key: "p95",
      header: "P50 / P95 / P99",
      align: "right",
      render: (row) => (
        <span className="tnum text-[11px] text-muted-foreground">
          {formatNumber(Math.round(row.p50))} / <span className="text-foreground">{formatNumber(Math.round(row.p95))}</span> / {formatNumber(Math.round(row.p99))} ms
        </span>
      ),
    },
    {
      key: "totalDurationMs",
      header: "Total time",
      align: "right",
      render: (row) => <span className="tnum text-[11.5px] text-foreground">{formatNumber(Math.round(row.totalDurationMs / 1_000))} s</span>,
    },
    {
      key: "failures",
      header: "Failures",
      align: "right",
      render: (row) => (
        <span className={row.failures > 0 ? "tnum text-[11.5px] text-danger" : "tnum text-[11.5px] text-muted-foreground"}>
          {formatNumber(row.failures)}
          {row.timeouts > 0 ? <span className="ml-1 text-[10px]">· {row.timeouts} timeouts</span> : null}
        </span>
      ),
    },
    {
      key: "lastSeenAt",
      header: "Last seen",
      align: "right",
      render: (row) => <span className="tnum text-[11px] text-muted-foreground">{formatAge(Math.max(0, data.generatedAt - row.lastSeenAt))} ago</span>,
    },
  ];

  return (
    <DataTable
      manual
      columns={columns}
      rows={data.queries.items}
      total={data.queries.total}
      page={page}
      pageCount={data.queries.pageCount}
      pageSize={data.queries.pageSize}
      onPageChange={onPageChange}
      sort={sort}
      onSortChange={onSortChange}
      getRowId={(row) => `${row.instanceId}:${row.fingerprint}`}
      loading={status === "loading"}
      emptyTitle="No normalized queries match these filters"
      emptyDescription="Clear a filter or widen the time range."
    />
  );
}