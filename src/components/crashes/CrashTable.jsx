import { DataTable } from "@/components/monitoring/DataTable";
import { SeverityBadge } from "@/components/monitoring/SeverityBadge";
import { CRASH_CATEGORY_LABEL, SYMBOLICATION_STATUS_LABEL } from "@/lib/monitoring/contracts";
import { formatAge, formatNumber } from "@/lib/format";

export function CrashTable({ data, sort, onSortChange, page, onPageChange, onSelect, status }) {
  const columns = [
    {
      key: "message",
      header: "Crash group",
      sortable: false,
      render: (row) => (
        <div className="min-w-0">
          <p className="truncate text-[12px] text-foreground">{row.message}</p>
          <p className="font-mono text-[10.5px] text-muted-foreground">{row.fingerprint}</p>
        </div>
      ),
    },
    { key: "category", header: "Category", render: (row) => <span className="text-[11.5px] text-muted-foreground">{CRASH_CATEGORY_LABEL[row.category] ?? row.category}</span> },
    { key: "severity", header: "Severity", render: (row) => <SeverityBadge severity={row.severity} /> },
    {
      key: "platforms",
      header: "Platform",
      render: (row) => <span className="text-[11.5px] text-muted-foreground">{row.platforms.join(", ")}</span>,
    },
    {
      key: "appVersions",
      header: "Versions",
      render: (row) => <span className="text-[11.5px] text-muted-foreground">{row.appVersions.slice(0, 2).join(", ")}{row.appVersions.length > 2 ? " +" : ""}</span>,
    },
    {
      key: "occurrences",
      header: "Occurrences",
      align: "right",
      render: (row) => <span className="tnum text-[11.5px] text-foreground">{formatNumber(row.occurrences)}</span>,
    },
    {
      key: "deviceCount",
      header: "Devices",
      align: "right",
      render: (row) => <span className="tnum text-[11.5px] text-foreground">{formatNumber(row.deviceCount)}</span>,
    },
    {
      key: "symbolication",
      header: "Symbols",
      render: (row) => <span className="text-[11px] text-muted-foreground">{SYMBOLICATION_STATUS_LABEL[row.symbolication] ?? row.symbolication}</span>,
    },
    {
      key: "lastAt",
      header: "Last seen",
      align: "right",
      render: (row) => <span className="tnum text-[11px] text-muted-foreground">{formatAge(Math.max(0, data.generatedAt - row.lastAt))} ago</span>,
    },
  ];

  return (
    <DataTable
      manual
      columns={columns}
      rows={data.groups.items}
      total={data.groups.total}
      page={page}
      pageCount={data.groups.pageCount}
      pageSize={data.groups.pageSize}
      onPageChange={onPageChange}
      sort={sort}
      onSortChange={onSortChange}
      onRowSelect={onSelect}
      getRowId={(row) => row.id}
      loading={status === "loading"}
      emptyTitle="No crash groups match these filters"
      emptyDescription="Widen the time range or clear a filter."
    />
  );
}