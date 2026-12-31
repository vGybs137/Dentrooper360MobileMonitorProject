import { Link } from "@tanstack/react-router";
import { ArrowUpRight } from "lucide-react";
import { ChartCard } from "@/components/monitoring/ChartCard";
import { EmptyState } from "@/components/monitoring/StateBlocks";
import { authEventLabel } from "@/lib/monitoring/contracts";
import { failureReasonLabel } from "@/lib/monitoring/auth-events";
import { formatClock, formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";

function Stat({ label, value, tone = "text-foreground" }) {
  return (
    <div className="rounded border border-border/60 px-2 py-1.5">
      <p className="text-[10px] uppercase tracking-[0.05em] text-muted-foreground">{label}</p>
      <p className={`tnum text-[15px] font-semibold ${tone}`}>{formatNumber(value)}</p>
    </div>
  );
}

/** Clinic-scoped authentication activity. */
export function ClinicSecurityCard({ detail, status = "ready" }) {
  const security = detail.security;

  return (
    <ChartCard
      title="Security activity"
      description={`${formatNumber(security.failures)} failed records in range`}
      tooltip="Authentication audit records for this clinic only. Routine login failures are informational; token reuse is always critical."
      status={status}
      skeletonRows={4}
      actions={
        <Link to="/monitoring/auth-security" search={{ clinic: detail.clinic.id }} className="inline-flex items-center gap-1 text-[11px] font-medium text-primary hover:underline">
          Module <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
        </Link>
      }
    >
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Stat label="Failures" value={security.failures} />
        <Stat label="Token reuse" value={security.reuse} tone={security.reuse > 0 ? "text-danger" : "text-foreground"} />
        <Stat label="Lockouts" value={security.lockouts} tone={security.lockouts > 0 ? "text-warning" : "text-foreground"} />
        <Stat label="Denied" value={security.denied} />
      </div>

      <div className="mt-3">
        {security.records.length === 0 ? (
          <EmptyState title="No audit records" description="No authentication activity was recorded for this clinic in the selected range." />
        ) : (
          <ul className="divide-y divide-border/60">
            {security.records.slice(0, 6).map((record) => (
              <li key={record.id} className="flex items-center justify-between gap-3 py-1.5">
                <span className="min-w-0">
                  <span className="block truncate text-[11.5px] text-foreground">{authEventLabel(record.eventType)}</span>
                  <span className="block truncate font-mono text-[10px] text-muted-foreground">
                    {formatClock(record.occurredAt)} · {record.deviceId ?? record.accountId ?? "—"}
                    {record.failureReason ? ` · ${failureReasonLabel(record.failureReason)}` : ""}
                  </span>
                </span>
                <span className={cn("shrink-0 text-[10.5px]", record.succeeded ? "text-success" : "text-danger")}>
                  {record.succeeded ? "succeeded" : "failed"}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </ChartCard>
  );
}