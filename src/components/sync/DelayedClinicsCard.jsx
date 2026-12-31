import { Link } from "@tanstack/react-router";
import { ArrowUpRight } from "lucide-react";
import { ChartCard } from "@/components/monitoring/ChartCard";
import { DataTable } from "@/components/monitoring/DataTable";
import { StatusBadge } from "@/components/monitoring/StatusBadge";
import { formatAge, formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";

const COLUMNS = [
  {
    key: "name",
    header: "Clinic",
    render: (row) => (
      <Link to="/clinics/$customerId" params={{ customerId: row.id }} className="inline-flex items-center gap-1 hover:underline">
        <span className="block max-w-[180px] truncate">{row.name}</span>
        <ArrowUpRight className="h-3 w-3 opacity-50" aria-hidden="true" />
      </Link>
    ),
    sortValue: (row) => row.name,
  },
  { key: "state", header: "Freshness", render: (row) => <StatusBadge state={row.state} />, sortValue: (row) => row.ageMs ?? Number.MAX_SAFE_INTEGER },
  {
    key: "ageMs",
    header: "Last success",
    align: "right",
    render: (row) => <span className={cn("tnum whitespace-nowrap", row.delayed && "text-warning")}>{row.ageMs === null ? "never" : formatAge(row.ageMs)}</span>,
    sortValue: (row) => row.ageMs ?? Number.MAX_SAFE_INTEGER,
  },
  { key: "executions", header: "Runs", align: "right", render: (row) => <span className="tnum">{formatNumber(row.executions)}</span>, sortValue: (row) => row.executions },
  {
    key: "failed",
    header: "Failed",
    align: "right",
    render: (row) => <span className={cn("tnum", row.failed > 0 && "text-danger")}>{formatNumber(row.failed)}</span>,
    sortValue: (row) => row.failed,
  },
];

/** Last successful synchronization per clinic, with delayed clinics first. */
export function DelayedClinicsCard({ data, status = "ready" }) {
  return (
    <ChartCard
      title="Clinic synchronization freshness"
      description={`${data.delayedClinics.length} of ${data.clinics.length} clinics behind schedule`}
      tooltip="Last successful synchronization per clinic. Healthy inside 10 minutes, degraded to 30 minutes, unhealthy beyond that. A clinic with no success is unknown, never healthy."
      status={status}
      skeletonRows={5}
    >
      <DataTable
        columns={COLUMNS}
        rows={data.clinics}
        pageSize={6}
        initialSort={{ key: "ageMs", dir: "desc" }}
        emptyTitle="No clinics in scope"
        footer={<span>Freshness threshold: 10 minutes</span>}
      />
    </ChartCard>
  );
}