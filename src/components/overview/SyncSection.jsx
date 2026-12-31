import { ChartCard } from "@/components/monitoring/ChartCard";
import { TimeSeriesChart } from "@/components/monitoring/TimeSeriesChart";
import { SERIES_COLORS } from "@/lib/chart-theme";
import { formatCompact, formatPercent } from "@/lib/format";

const TREND_SERIES = [
  { key: "success", label: "Succeeded", color: SERIES_COLORS.success, type: "area" },
  { key: "failed", label: "Failed", color: SERIES_COLORS.failed, type: "area" },
];

const VOLUME_SERIES = [{ key: "records", label: "Records synchronized", color: SERIES_COLORS.records, type: "bar" }];

export function SyncSection({ charts, range, status = "ready" }) {
  const trend = charts.syncTrend ?? [];
  const totalSuccess = trend.reduce((sum, point) => sum + point.success, 0);
  const totalFailed = trend.reduce((sum, point) => sum + point.failed, 0);
  const totalRuns = totalSuccess + totalFailed;
  const successRate = totalRuns > 0 ? (totalSuccess / totalRuns) * 100 : 0;

  return (
    <div className="grid gap-2.5 xl:grid-cols-2">
      <ChartCard
        title="Synchronization success vs failure"
        description={`${formatCompact(totalRuns)} executions · ${formatPercent(successRate, 1)} success`}
        tooltip="Synchronization executions per bucket, split into successful and failed runs across every clinic and service instance."
        status={status}
        skeletonRows={5}
      >
        <TimeSeriesChart data={trend} series={TREND_SERIES} stacked bucketMinutes={range.bucketMinutes} />
      </ChartCard>

      <ChartCard
        title="Synchronization record volume"
        description="Records pushed and pulled per bucket"
        tooltip="Volume of records transferred by the synchronization engine. Drops usually indicate stalled customer services rather than reduced activity."
        status={status}
        skeletonRows={5}
      >
        <TimeSeriesChart data={charts.syncVolume ?? []} series={VOLUME_SERIES} bucketMinutes={range.bucketMinutes} />
      </ChartCard>
    </div>
  );
}