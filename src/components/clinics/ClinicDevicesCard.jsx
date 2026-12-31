import { ChartCard } from "@/components/monitoring/ChartCard";
import { DataTable } from "@/components/monitoring/DataTable";
import { formatAge } from "@/lib/format";
import { cn } from "@/lib/utils";

const COLUMNS = [
  { key: "id", header: "Device", render: (row) => <span className="block max-w-[130px] truncate font-mono text-[10.5px]">{row.id}</span> },
  { key: "platform", header: "Platform", render: (row) => <span className="capitalize">{row.platform}</span> },
  { key: "appVersion", header: "App", render: (row) => <span className="tnum">v{row.appVersion}</span> },
  { key: "osVersion", header: "OS", render: (row) => <span className="tnum">{row.osVersion}</span> },
  {
    key: "sessionValid",
    header: "Session",
    render: (row) => <span className={cn("text-[11px]", row.sessionValid ? "text-success" : "text-muted-foreground")}>{row.sessionValid ? "valid" : "expired"}</span>,
    sortValue: (row) => (row.sessionValid ? 1 : 0),
  },
  { key: "locked", header: "Locked", render: (row) => <span className={cn("text-[11px]", row.locked ? "text-danger" : "text-muted-foreground")}>{row.locked ? "yes" : "no"}</span> },
  {
    key: "lastSeenAt",
    header: "Last seen",
    align: "right",
    render: (row) => <span className="tnum whitespace-nowrap">{formatAge(Date.now() - row.lastSeenAt)}</span>,
    sortValue: (row) => row.lastSeenAt,
  },
];

/** Registered devices and provider sessions for a clinic. */
export function ClinicDevicesCard({ detail, status = "ready" }) {
  return (
    <ChartCard
      title="Devices and sessions"
      description={`${detail.devices.total} registered · ${detail.devices.validSessions} valid sessions · ${detail.devices.locked} locked`}
      tooltip="A valid session means the device holds a credential that has not expired or been revoked. It does not mean the user is actively working."
      status={status}
      skeletonRows={4}
    >
      <DataTable
        columns={COLUMNS}
        rows={detail.devices.list}
        pageSize={6}
        initialSort={{ key: "lastSeenAt", dir: "desc" }}
        emptyTitle="No devices"
        emptyDescription="No mobile installation is registered for this clinic."
      />
    </ChartCard>
  );
}