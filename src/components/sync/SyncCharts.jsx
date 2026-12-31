import { ChartCard } from "@/components/monitoring/ChartCard";
import { DistributionChart } from "@/components/monitoring/DistributionChart";
import { TimeSeriesChart } from "@/components/monitoring/TimeSeriesChart";
import { CHART_COLORS, SERIES_COLORS } from "@/lib/chart-theme";
import { SYNC_DIRECTION, SYNC_DIRECTION_LABEL } from "@/lib/monitoring/contracts";
import { formatCompact, formatPercent } from "@/lib/format";

const TREND_SERIES = [
  { key: "success", label: "Succeeded", color: SERIES_COLORS.success, type: "area" },
  { key: "partial", label: "Partial", color: SERIES_COLORS.p95, type: "area" },
  { key: "failed", label: "Failed", color: SERIES_COLORS.failed, type: "area" },
];

const DIRECTION_SERIES = [
  { key: SYNC_DIRECTION.CORE_PUSH, label: SYNC_DIRECTION_LABEL[SYNC_DIRECTION.CORE_PUSH], color: CHART_COLORS.blue, type: "bar" },
  { key: SYNC_DIRECTION.CORE_PULL, label: SYNC_DIRECTION_LABEL[SYNC_DIRECTION.CORE_PULL], color: CHART_COLORS.teal, type: "bar" },
  { key: SYNC_DIRECTION.MOBILE_PUSH, label: SYNC_DIRECTION_LABEL[SYNC_DIRECTION.MOBILE_PUSH], color: CHART_COLORS.violet, type: "bar" },
  { key: SYNC_DIRECTION.MOBILE_PULL, label: SYNC_DIRECTION_LABEL[SYNC_DIRECTION.MOBILE_PULL], color: CHART_COLORS.cyan, type: "bar" },
  { key: SYNC_DIRECTION.CORE_ACK, label: SYNC_DIRECTION_LABEL[SYNC_DIRECTION.CORE_ACK], color: CHART_COLORS.slate, type: "bar" },
];

const RECORD_SERIES = [
  { key: "created", label: "Created", color: SERIES_COLORS.success, type: "bar" },
  { key: "updated", label: "Updated", color: SERIES_COLORS.requests, type: "bar" },
  { key: "deleted", label: "Deleted", color: SERIES_COLORS.failed, type: "bar" },
];

const DURATION_SERIES = [
  { key: "p50", label: "P50 duration", color: CHART_COLORS.teal },
  { key: "p95", label: "P95 duration", color: CHART_COLORS.amber },
];

/** Synchronization volume, direction split, record operations and latency. */
export function SyncCharts({ data, status = "ready" }) {
  const summary = data.summary;

  return (
    <div className="space-y-2.5">
      <div className="grid gap-2.5 xl:grid-cols-[1.45fr_1fr]">
        <ChartCard
          title="Execution outcomes"
          description={`${formatCompact(summary.executionsTotal)} executions · ${formatPercent(summary.successRate, 1)} success`}
          tooltip="Synchronization executions per bucket split by outcome. Estate estimate from the metric layer for the selected range and clinic scope."
          status={status}
          skeletonRows={5}
        >
          <TimeSeriesChart data={data.charts.trend} series={TREND_SERIES} stacked bucketMinutes={data.range.bucketMinutes} />
        </ChartCard>

        <ChartCard
          title="Volume by direction"
          description="Core push, Core pull, mobile push, mobile pull, acknowledgement"
          tooltip="Execution volume split across the five synchronization operations. Shares are applied to the same execution total as the outcome chart, so both add up."
          status={status}
          skeletonRows={5}
        >
          <TimeSeriesChart data={data.charts.directions} series={DIRECTION_SERIES} stacked bucketMinutes={data.range.bucketMinutes} />
        </ChartCard>
      </div>

      <div className="grid gap-2.5 xl:grid-cols-2">
        <ChartCard
          title="Records by operation"
          description={`${formatCompact(summary.recordTotals.created + summary.recordTotals.updated + summary.recordTotals.deleted)} records moved`}
          tooltip="Records created, updated and deleted by synchronization per bucket, summed across every entity type."
          status={status}
          skeletonRows={4}
        >
          <TimeSeriesChart data={data.charts.records} series={RECORD_SERIES} stacked bucketMinutes={data.range.bucketMinutes} />
        </ChartCard>

        <ChartCard
          title="Execution duration"
          description="P50 and P95 of synchronization runs"
          tooltip="Median and 95th percentile execution duration per bucket. Rising P95 with flat P50 usually means one clinic or batch is slow."
          status={status}
          skeletonRows={4}
        >
          <TimeSeriesChart data={data.charts.duration} series={DURATION_SERIES} valueFormatter={(value) => `${value} ms`} yTickFormatter={(value) => `${Math.round(value)}`} />
        </ChartCard>
      </div>

      <ChartCard
        title="Volume by entity type"
        description="Records synchronized per entity category in the execution buffer"
        tooltip="Record volume grouped by entity category for executions in the selected range. The entity registry is extensible."
        status={status}
        skeletonRows={4}
      >
        <DistributionChart data={data.charts.entities} variant="bars" height={Math.max(160, (data.charts.entities?.length ?? 0) * 26)} valueLabel="records" emptyTitle="No entity volume in range" />
      </ChartCard>
    </div>
  );
}