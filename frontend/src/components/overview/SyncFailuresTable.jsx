import { ChartCard } from "@/components/monitoring/ChartCard";
import { DataTable } from "@/components/monitoring/DataTable";
import { customerName, serviceName } from "@/lib/monitoring/lookup";
import { formatClock, formatDuration, formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";

const STATUS_STYLES = {
  success: "border-success/30 bg-success/10 text-success",
  failed: "border-danger/30 bg-danger/10 text-danger",
  partial: "border-warning/30 bg-warning/10 text-warning",
};

function StatusCell({ status }) {
  return (
    <span className={cn("inline-flex rounded border px-1.5 py-0.5 text-[10.5px] font-medium capitalize", STATUS_STYLES[status] ?? STATUS_STYLES.partial)}>
      {status}
    </span>
  );
}

const COLUMNS = [
  {
    key: "startedAt",
    header: "Started",
    render: (row) => <span className="tnum whitespace-nowrap font-mono text-[11px] text-muted-foreground">{formatClock(row.startedAt)}</span>,
    sortValue: (row) => row.startedAt,
  },
  { key: "customerId", header: "Clinic", render: (row) => <span className="block max-w-[170px] truncate">{customerName(row.clinics, row.customerId)}</span> },
  { key: "serviceInstanceId", header: "Service", render: (row) => <span className="whitespace-nowrap font-mono text-[10.5px]">{serviceName(row.services, row.serviceInstanceId)}</span> },
  { key: "direction", header: "Direction", render: (row) => <span className="capitalize">{row.direction}</span> },
  { key: "status", header: "Status", render: (row) => <StatusCell status={row.status} /> },
  {
    key: "recordCount",
    header: "Records",
    align: "right",
    render: (row) => <span className="tnum">{formatNumber(row.recordCount)}</span>,
    sortValue: (row) => row.recordCount,
  },
  {
    key: "durationMs",
    header: "Duration",
    align: "right",
    render: (row) => <span className="tnum whitespace-nowrap">{formatDuration(row.durationMs)}</span>,
    sortValue: (row) => row.durationMs,
  },
  {
    key: "errorCode",
    header: "Code",
    render: (row) => <span className="whitespace-nowrap font-mono text-[10.5px] text-muted-foreground">{row.errorCode ?? "—"}</span>,
  },
];

export function SyncFailuresTable({ executions, clinics, services, onSelect, status = "ready" }) {
  const rows = (executions ?? []).map((execution) => ({ ...execution, clinics, services }));

  return (
    <ChartCard
      title="Recent synchronization failures"
      description="Failed and partial executions, newest first"
      tooltip="Individual synchronization runs that failed or completed partially. Payload contents are never recorded."
      status={status}
      skeletonRows={4}
    >
      <DataTable
        columns={COLUMNS}
        rows={rows}
        pageSize={5}
        onRowSelect={onSelect}
        emptyTitle="No synchronization failures"
        emptyDescription="Every synchronization execution in this range completed successfully."
        initialSort={{ key: "startedAt", dir: "desc" }}
      />
    </ChartCard>
  );
}