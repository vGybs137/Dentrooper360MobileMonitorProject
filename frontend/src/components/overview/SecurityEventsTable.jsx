import { ChartCard } from "@/components/monitoring/ChartCard";
import { DataTable } from "@/components/monitoring/DataTable";
import { authEventLabel } from "@/lib/monitoring/contracts";
import { failureReasonLabel } from "@/lib/monitoring/auth-events";
import { customerName } from "@/lib/monitoring/lookup";
import { formatClock } from "@/lib/format";
import { cn } from "@/lib/utils";

function OutcomeBadge({ succeeded }) {
  return (
    <span
      className={cn(
        "inline-flex rounded border px-1.5 py-0.5 text-[10.5px] font-medium",
        succeeded ? "border-success/30 bg-success/10 text-success" : "border-danger/30 bg-danger/10 text-danger",
      )}
    >
      {succeeded ? "Succeeded" : "Failed"}
    </span>
  );
}

const COLUMNS = [
  {
    key: "occurredAt",
    header: "Time",
    render: (row) => <span className="tnum whitespace-nowrap font-mono text-[11px] text-muted-foreground">{formatClock(row.occurredAt)}</span>,
    sortValue: (row) => row.occurredAt,
  },
  { key: "succeeded", header: "Outcome", render: (row) => <OutcomeBadge succeeded={row.succeeded} />, sortable: false },
  {
    key: "eventType",
    header: "Event",
    render: (row) => <span className="block max-w-[170px] truncate">{authEventLabel(row.eventType)}</span>,
    sortValue: (row) => authEventLabel(row.eventType),
  },
  { key: "customerId", header: "Clinic", render: (row) => <span className="block max-w-[160px] truncate">{customerName(row.clinics, row.customerId)}</span> },
  { key: "accountId", header: "Account", render: (row) => <span className="whitespace-nowrap font-mono text-[10.5px] text-muted-foreground">{row.accountId ?? "—"}</span> },
  {
    key: "failureReason",
    header: "Reason",
    render: (row) => <span className="whitespace-nowrap text-[11px] text-muted-foreground">{failureReasonLabel(row.failureReason)}</span>,
  },
];

export function SecurityEventsTable({ events, clinics, onSelect, status = "ready" }) {
  const rows = (events ?? []).map((event) => ({ ...event, clinics }));

  return (
    <ChartCard
      title="Recent security events"
      description="Authentication audit records with synthetic identifiers only"
      tooltip="Sign-in, refresh, pairing, clinic-switch and authorization outcomes from the audit buffer. No credentials, tokens or personal data are recorded."
      status={status}
      skeletonRows={4}
    >
      <DataTable
        columns={COLUMNS}
        rows={rows}
        pageSize={5}
        onRowSelect={onSelect}
        emptyTitle="No security events"
        emptyDescription="No authentication activity was recorded in this range."
        initialSort={{ key: "occurredAt", dir: "desc" }}
      />
    </ChartCard>
  );
}