import { DataTable } from "@/components/monitoring/DataTable";
import { StatusBadge } from "@/components/monitoring/StatusBadge";
import { RELEASE_COMPONENT_LABEL, RELEASE_STATUS_LABEL } from "@/lib/monitoring/contracts";
import { formatDate, formatNumber, formatPercent } from "@/lib/format";

const STATE_BY_RELEASE = { current: "healthy", previous: "degraded", retired: "unknown" };

export function ReleaseTable({ data, sort, onSortChange, page, onPageChange, onSelect, status }) {
  const columns = [
    {
      key: "version",
      header: "Release",
      render: (row) => (
        <div className="min-w-0">
          <p className="text-[12px] text-foreground">
            {row.version} <span className="text-[10.5px] text-muted-foreground">· build {row.build}</span>
          </p>
          <p className="text-[10.5px] text-muted-foreground">{RELEASE_COMPONENT_LABEL[row.component] ?? row.component}</p>
        </div>
      ),
    },
    { key: "status", header: "Status", render: (row) => <StatusBadge state={STATE_BY_RELEASE[row.status] ?? "unknown"} label={RELEASE_STATUS_LABEL[row.status] ?? row.status} /> },
    {
      key: "releasedAt",
      header: "Released",
      render: (row) => <span className="text-[11px] text-muted-foreground">{row.releasedAt ? formatDate(row.releasedAt) : "Unknown"}</span>,
    },
    {
      key: "reportingCount",
      header: "Reporting",
      align: "right",
      render: (row) => <span className="tnum text-[11.5px] text-foreground">{formatNumber(row.reportingCount)}</span>,
    },
    {
      key: "errorRate",
      header: "Error rate",
      align: "right",
      render: (row) => <span className="tnum text-[11.5px] text-foreground">{row.errorRate === null ? "—" : formatPercent(row.errorRate, 2)}</span>,
    },
    {
      key: "crashFreeSessions",
      header: "Crash-free",
      align: "right",
      render: (row) => (
        <span className="tnum text-[11.5px] text-foreground">
          {row.component === "mobile_app" && row.crashFreeSessions !== null ? formatPercent(row.crashFreeSessions, 2) : "—"}
        </span>
      ),
    },
    {
      key: "startupP95",
      header: "Startup P95",
      align: "right",
      render: (row) => <span className="tnum text-[11.5px] text-foreground">{row.component === "mobile_app" ? `${formatNumber(Math.round(row.startupP95 ?? 0))} ms` : "—"}</span>,
    },
    {
      key: "knownRegressions",
      header: "Regressions",
      align: "right",
      render: (row) => (
        <span className={row.regressions.length > 0 ? "tnum text-[11.5px] font-medium text-danger" : "tnum text-[11.5px] text-muted-foreground"}>
          {row.regressions.length}
        </span>
      ),
    },
  ];

  return (
    <DataTable
      manual
      columns={columns}
      rows={data.releases.items}
      total={data.releases.total}
      page={page}
      pageCount={data.releases.pageCount}
      pageSize={data.releases.pageSize}
      onPageChange={onPageChange}
      sort={sort}
      onSortChange={onSortChange}
      onRowSelect={onSelect}
      getRowId={(row) => row.id}
      loading={status === "loading"}
      emptyTitle="No releases match these filters"
    />
  );
}