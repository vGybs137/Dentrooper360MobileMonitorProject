import { ChartCard } from "@/components/monitoring/ChartCard";
import { DataTable } from "@/components/monitoring/DataTable";
import { SeverityBadge } from "@/components/monitoring/SeverityBadge";
import { COMPONENT_LABEL } from "@/lib/monitoring/contracts";
import { formatClock, formatDuration } from "@/lib/format";

const COLUMNS = [
  {
    key: "timestamp",
    header: "Time",
    render: (row) => <span className="tnum whitespace-nowrap font-mono text-[11px] text-muted-foreground">{formatClock(row.timestamp)}</span>,
    sortValue: (row) => row.timestamp,
  },
  { key: "severity", header: "Severity", render: (row) => <SeverityBadge severity={row.severity} /> },
  {
    key: "component",
    header: "Component",
    render: (row) => <span className="whitespace-nowrap">{COMPONENT_LABEL[row.component] ?? row.component}</span>,
  },
  {
    key: "message",
    header: "Message",
    render: (row) => (
      <span className="block max-w-[380px] truncate text-[11.5px]" title={row.message}>
        {row.message}
      </span>
    ),
  },
  {
    key: "durationMs",
    header: "Duration",
    align: "right",
    render: (row) => <span className="tnum whitespace-nowrap">{row.durationMs ? formatDuration(row.durationMs) : "—"}</span>,
    sortValue: (row) => row.durationMs ?? 0,
  },
  {
    key: "errorCode",
    header: "Code",
    render: (row) => <span className="whitespace-nowrap font-mono text-[10.5px] text-muted-foreground">{row.errorCode ?? "—"}</span>,
  },
];

export function RecentErrorsTable({ events, onSelect, status = "ready" }) {
  return (
    <ChartCard
      title="Recent errors"
      description="Error and critical events received from every component"
      tooltip="The newest error and critical events. Select a row to inspect the standardized monitoring event."
      status={status}
      skeletonRows={5}
    >
      <DataTable
        columns={COLUMNS}
        rows={events ?? []}
        pageSize={6}
        searchable
        searchPlaceholder="Search errors"
        onRowSelect={onSelect}
        emptyTitle="No errors in this range"
        emptyDescription="Nothing at error or critical severity was received for the current scope."
        initialSort={{ key: "timestamp", dir: "desc" }}
      />
    </ChartCard>
  );
}