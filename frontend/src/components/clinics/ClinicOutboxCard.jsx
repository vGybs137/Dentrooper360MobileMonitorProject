import { Link } from "@tanstack/react-router";
import { ArrowUpRight } from "lucide-react";
import { ChartCard } from "@/components/monitoring/ChartCard";
import { DistributionChart } from "@/components/monitoring/DistributionChart";
import { formatNumber } from "@/lib/format";

function Stat({ label, value, tone = "text-foreground" }) {
  return (
    <div className="rounded border border-border/60 px-2 py-1.5">
      <p className="text-[10px] uppercase tracking-[0.05em] text-muted-foreground">{label}</p>
      <p className={`tnum text-[15px] font-semibold ${tone}`}>{formatNumber(value)}</p>
    </div>
  );
}

/** Clinic-scoped queue depth and entity split. */
export function ClinicOutboxCard({ detail, status = "ready" }) {
  const remote = detail.outbox.remote ?? {};
  const core = detail.outbox.core ?? {};

  return (
    <ChartCard
      title="Outbox queues"
      description={`${formatNumber(detail.outbox.pending)} pending records`}
      tooltip="Pending, processing and failed records for this clinic's two outboxes. The Core outbox has no conflict or error status."
      status={status}
      skeletonRows={4}
      actions={
        <Link to="/monitoring/outbox-queues" search={{ clinic: detail.clinic.id }} className="inline-flex items-center gap-1 text-[11px] font-medium text-primary hover:underline">
          Module <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
        </Link>
      }
    >
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Stat label="Remote pending" value={remote.pending ?? 0} />
        <Stat label="Core pending" value={core.pending ?? 0} />
        <Stat label="Processing" value={(remote.processing ?? 0) + (core.processing ?? 0)} />
        <Stat label="Failed / conflict" value={(remote.error ?? 0) + (remote.conflict ?? 0)} tone="text-danger" />
      </div>

      <div className="mt-3">
        {detail.charts.outbox.length === 0 ? (
          <p className="py-4 text-center text-[11px] text-muted-foreground">No pending records for this clinic.</p>
        ) : (
          <DistributionChart data={detail.charts.outbox} variant="bars" height={Math.max(120, detail.charts.outbox.length * 26)} valueLabel="records" />
        )}
      </div>
    </ChartCard>
  );
}