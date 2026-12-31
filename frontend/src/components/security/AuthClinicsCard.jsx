import { Link } from "@tanstack/react-router";
import { ArrowUpRight } from "lucide-react";
import { ChartCard } from "@/components/monitoring/ChartCard";
import { DataTable } from "@/components/monitoring/DataTable";
import { AUTH_RISK } from "@/lib/monitoring/contracts";
import { formatNumber, formatPercent } from "@/lib/format";
import { cn } from "@/lib/utils";

const RISK_STYLES = {
  [AUTH_RISK.NONE]: "border-border bg-muted/60 text-muted-foreground",
  [AUTH_RISK.LOW]: "border-info/30 bg-info/10 text-info",
  [AUTH_RISK.MEDIUM]: "border-warning/30 bg-warning/10 text-warning",
  [AUTH_RISK.HIGH]: "border-danger/30 bg-danger/10 text-danger",
};

function RiskBadge({ risk }) {
  return (
    <span className={cn("inline-flex rounded border px-1.5 py-0.5 text-[10.5px] font-medium capitalize", RISK_STYLES[risk] ?? RISK_STYLES.none)}>
      {risk}
    </span>
  );
}

const COLUMNS = [
  {
    key: "name",
    header: "Clinic",
    render: (row) => (
      <Link to="/clinics/$customerId" params={{ customerId: row.id }} className="inline-flex items-center gap-1 hover:underline">
        <span className="block max-w-[170px] truncate">{row.name}</span>
        <ArrowUpRight className="h-3 w-3 opacity-50" aria-hidden="true" />
      </Link>
    ),
    sortValue: (row) => row.name,
  },
  {
    key: "failureRate",
    header: "Login failure rate",
    align: "right",
    render: (row) => <span className={cn("tnum", row.failureRate > 15 && "text-warning")}>{formatPercent(row.failureRate, 1)}</span>,
    sortValue: (row) => row.failureRate,
  },
  { key: "failures", header: "Failures", align: "right", render: (row) => <span className="tnum">{formatNumber(row.failures)}</span>, sortValue: (row) => row.failures },
  { key: "reuse", header: "Reuse", align: "right", render: (row) => <span className={cn("tnum", row.reuse > 0 && "text-danger")}>{formatNumber(row.reuse)}</span>, sortValue: (row) => row.reuse },
  { key: "lockouts", header: "Lockouts", align: "right", render: (row) => <span className="tnum">{formatNumber(row.lockouts)}</span>, sortValue: (row) => row.lockouts },
  { key: "denied", header: "Denied", align: "right", render: (row) => <span className="tnum">{formatNumber(row.denied)}</span>, sortValue: (row) => row.denied },
  { key: "risk", header: "Risk", render: (row) => <RiskBadge risk={row.risk} />, sortValue: (row) => row.riskScore },
];

/** Clinics ranked by security activity in the selected range. */
export function AuthClinicsCard({ clinics, status = "ready" }) {
  return (
    <ChartCard
      title="Clinics with elevated security activity"
      description="Ranked by weighted risk, not raw volume"
      tooltip="A clinic is elevated when its login failure rate exceeds 15% or token reuse was detected. Weighted risk counts critical events higher than routine failures."
      status={status}
      skeletonRows={4}
    >
      <DataTable
        columns={COLUMNS}
        rows={clinics}
        pageSize={8}
        initialSort={{ key: "risk", dir: "desc" }}
        emptyTitle="No clinic activity"
        emptyDescription="No authentication records were recorded for any clinic in this range."
      />
    </ChartCard>
  );
}