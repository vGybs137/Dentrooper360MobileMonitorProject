import { ChartCard } from "@/components/monitoring/ChartCard";
import { DistributionChart } from "@/components/monitoring/DistributionChart";
import { TimeSeriesChart } from "@/components/monitoring/TimeSeriesChart";
import { CHART_COLORS } from "@/lib/chart-theme";
import { formatNumber, formatPercent } from "@/lib/format";

const CONNECTIVITY_SERIES = [{ key: "connectivity", label: "Connectivity", color: CHART_COLORS.green, type: "area" }];
const ERROR_SERIES = [
  { key: "failed", label: "Failed operations", color: CHART_COLORS.red, type: "bar" },
  { key: "transactions", label: "Failed transactions", color: CHART_COLORS.amber, type: "bar" },
  { key: "deadlocks", label: "Deadlocks", color: CHART_COLORS.violet, type: "line" },
];
const LATENCY_SERIES = [{ key: "p95", label: "P95 query latency", color: CHART_COLORS.amber, type: "line" }];

/** Connectivity, latency, failures and engine mix. */
export function DatabaseCharts({ data, status = "ready" }) {
  const bucket = data.range.bucketMinutes;
  return (
    <div className="grid gap-2.5 xl:grid-cols-2">
      <ChartCard
        title="Database connectivity"
        description={`${data.summary.connected} of ${data.summary.total} instances connected`}
        tooltip="Successful observations divided by all observations per bucket. A gap is not treated as availability."
        status={status}
        skeletonRows={5}
      >
        <TimeSeriesChart data={data.charts.connectivity} series={CONNECTIVITY_SERIES} bucketMinutes={bucket} valueFormatter={(value) => formatPercent(value, 2)} yTickFormatter={(value) => `${Math.round(value)}%`} />
      </ChartCard>

      <ChartCard
        title="Query latency"
        description={`P95 ${formatNumber(data.summary.queryP95)} ms`}
        tooltip="95th percentile statement duration reported by the engine, averaged per bucket."
        status={status}
        skeletonRows={5}
      >
        <TimeSeriesChart data={data.charts.latency} series={LATENCY_SERIES} bucketMinutes={bucket} valueFormatter={(value) => `${formatNumber(value)} ms`} />
      </ChartCard>

      <ChartCard
        title="Failed operations and transactions"
        description={`${formatNumber(data.summary.errors)} failed operations in range`}
        tooltip="Failed statements, rolled-back transactions and deadlocks. Core databases do not expose deadlocks."
        status={status}
        skeletonRows={5}
      >
        <TimeSeriesChart data={data.charts.errors} series={ERROR_SERIES} stacked bucketMinutes={bucket} />
      </ChartCard>

      <ChartCard title="Databases by engine" description="Remote, Core and on-device layers" tooltip="Each engine has different collection capabilities, so counts are shown per layer rather than as one total." status={status} skeletonRows={4}>
        <DistributionChart data={data.charts.engineMix} height={180} valueLabel="databases" />
      </ChartCard>

      <ChartCard title="Migration state" description="Schema versions across databases and devices" tooltip="Pending and failed migrations across the remote engine, Core databases and local SQLite stores." status={status} skeletonRows={4}>
        <DistributionChart data={data.charts.migrationMix} variant="bars" height={170} valueLabel="databases" emptyTitle="No migration data" />
      </ChartCard>
    </div>
  );
}