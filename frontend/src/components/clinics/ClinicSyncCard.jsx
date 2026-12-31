import { Link } from "@tanstack/react-router";
import { ArrowUpRight } from "lucide-react";
import { ChartCard } from "@/components/monitoring/ChartCard";
import { TimeSeriesChart } from "@/components/monitoring/TimeSeriesChart";
import { EmptyState } from "@/components/monitoring/StateBlocks";
import { SyncStatusBadge } from "@/components/sync/SyncStatusBadge";
import { SERIES_COLORS } from "@/lib/chart-theme";
import { SYNC_DIRECTION_LABEL } from "@/lib/monitoring/contracts";
import { formatClock, formatDuration, formatNumber, formatPercent } from "@/lib/format";

const TREND_SERIES = [
  { key: "success", label: "Succeeded", color: SERIES_COLORS.success, type: "area" },
  { key: "failed", label: "Failed", color: SERIES_COLORS.failed, type: "area" },
];

/** Clinic-scoped synchronization trend and recent runs. */
export function ClinicSyncCard({ detail, status = "ready" }) {
  return (
    <ChartCard
      title="Synchronization"
      description={`${formatPercent(detail.sync.successRate, 1)} success · ${formatNumber(detail.sync.executions.length)} runs in range`}
      tooltip="Synchronization executions for this clinic only. Success rate is computed from executions in the selected range."
      status={status}
      skeletonRows={5}
      actions={
        <Link to="/monitoring/synchronization" search={{ clinic: detail.clinic.id }} className="inline-flex items-center gap-1 text-[11px] font-medium text-primary hover:underline">
          Module <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
        </Link>
      }
    >
      <TimeSeriesChart data={detail.charts.syncTrend} series={TREND_SERIES} stacked bucketMinutes={detail.range.bucketMinutes} height={150} />

      <div className="mt-3">
        {detail.sync.executions.length === 0 ? (
          <EmptyState title="No executions in range" description="This clinic has no synchronization execution in the selected window." />
        ) : (
          <ul className="divide-y divide-border/60">
            {detail.sync.executions.slice(0, 6).map((execution) => (
              <li key={execution.id} className="flex items-center justify-between gap-3 py-1.5">
                <span className="min-w-0">
                  <span className="block truncate text-[11.5px] text-foreground">
                    {SYNC_DIRECTION_LABEL[execution.direction] ?? execution.direction} · {formatNumber(execution.recordCount)} records
                  </span>
                  <span className="block truncate font-mono text-[10px] text-muted-foreground">
                    {formatClock(execution.startedAt)} · {formatDuration(execution.durationMs)}
                    {execution.errorCode ? ` · ${execution.errorCode}` : ""}
                  </span>
                </span>
                <SyncStatusBadge status={execution.status} />
              </li>
            ))}
          </ul>
        )}
      </div>
    </ChartCard>
  );
}