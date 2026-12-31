import { ChartCard } from "@/components/monitoring/ChartCard";
import { DistributionChart } from "@/components/monitoring/DistributionChart";
import { TimeSeriesChart } from "@/components/monitoring/TimeSeriesChart";
import { CHART_COLORS } from "@/lib/chart-theme";
import { formatNumber } from "@/lib/format";

const ACTIVITY_SERIES = [
  { key: "launches", label: "Launches", color: CHART_COLORS.blue, type: "area" },
  { key: "errors", label: "Errors", color: CHART_COLORS.red, type: "bar" },
];
const ERROR_SERIES = [
  { key: "errors", label: "Runtime errors", color: CHART_COLORS.red, type: "bar" },
  { key: "timeouts", label: "Timeouts", color: CHART_COLORS.amber, type: "bar" },
];
const STARTUP_SERIES = [{ key: "p95", label: "Startup P95", color: CHART_COLORS.violet, type: "line" }];

/** Launches, errors, startup and distributions across the mobile estate. */
export function MobileCharts({ data, status = "ready" }) {
  const bucket = data.range.bucketMinutes;
  return (
    <div className="grid gap-2.5 xl:grid-cols-2">
      <ChartCard
        title="Application activity"
        description={`${formatNumber(data.summary.launches)} launches in ${data.range.label}`}
        tooltip="Launches and runtime errors per bucket. Launch volume is an extension that needs new client telemetry."
        status={status}
        skeletonRows={5}
      >
        <TimeSeriesChart data={data.charts.launches} series={ACTIVITY_SERIES} bucketMinutes={bucket} />
      </ChartCard>

      <ChartCard
        title="Errors and timeouts"
        description={`${formatNumber(data.summary.errors)} errors · ${data.summary.groups} groups`}
        tooltip="Runtime errors and request timeouts. Network timeouts are distinct from backend API failures."
        status={status}
        skeletonRows={5}
      >
        <TimeSeriesChart data={data.charts.errors} series={ERROR_SERIES} stacked bucketMinutes={bucket} />
      </ChartCard>

      <ChartCard title="Startup duration" description={`P95 ${formatNumber(data.summary.startupP95)} ms`} tooltip="95th percentile cold start duration from raw samples." status={status} skeletonRows={4}>
        <TimeSeriesChart data={data.charts.startup} series={STARTUP_SERIES} bucketMinutes={bucket} valueFormatter={(value) => `${formatNumber(value)} ms`} />
      </ChartCard>

      <ChartCard title="Devices by platform" description="iOS and Android" tooltip="Registered devices by operating system." status={status} skeletonRows={4}>
        <DistributionChart data={data.charts.platforms} height={180} valueLabel="devices" />
      </ChartCard>

      <ChartCard title="Application versions" description="Version distribution across devices" tooltip="Outdated versions are visible here; an old version is not itself a fault." status={status} skeletonRows={4}>
        <DistributionChart data={data.charts.versions} variant="bars" height={180} valueLabel="devices" emptyTitle="No versions reported" />
      </ChartCard>

      <ChartCard title="Errors by category" description="Grouped by sanitized category" tooltip="Categories come from the error registry, never from free text." status={status} skeletonRows={4}>
        <DistributionChart data={data.charts.categories} variant="bars" height={180} valueLabel="errors" emptyTitle="No errors in range" />
      </ChartCard>
    </div>
  );
}