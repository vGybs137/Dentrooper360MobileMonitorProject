import { ChartCard } from "@/components/monitoring/ChartCard";
import { DistributionChart } from "@/components/monitoring/DistributionChart";
import { TimeSeriesChart } from "@/components/monitoring/TimeSeriesChart";
import { SERIES_COLORS } from "@/lib/chart-theme";
import { formatCompact, formatPercent } from "@/lib/format";

const ACTIVITY_SERIES = [
  { key: "success", label: "Succeeded", color: SERIES_COLORS.success, type: "bar" },
  { key: "failure", label: "Failed", color: SERIES_COLORS.failed, type: "bar" },
];

/** Authentication trends, failure reasons and event categories. */
export function AuthCharts({ data, status = "ready" }) {
  const activity = data.charts.activity ?? [];
  const failures = activity.reduce((sum, point) => sum + point.failure, 0);
  const total = activity.reduce((sum, point) => sum + point.failure + point.success, 0);

  return (
    <div className="grid gap-2.5 xl:grid-cols-2">
      <ChartCard
        title="Authentication activity"
        description={`${formatCompact(failures)} failed of ${formatCompact(total)} records in range`}
        tooltip="Audit records per bucket, split by outcome. Counted from the audit buffer for the selected range and clinic scope."
        status={status}
        skeletonRows={5}
      >
        <TimeSeriesChart data={activity} series={ACTIVITY_SERIES} stacked bucketMinutes={data.range.bucketMinutes} />
      </ChartCard>

      <ChartCard
        title="Failure reason distribution"
        description={`${formatPercent(total > 0 ? (failures / total) * 100 : 0, 1)} of records failed`}
        tooltip="Failure reasons recorded on rejected authentication attempts. Reasons are a closed allowlist, never free text."
        status={status}
        skeletonRows={4}
      >
        <DistributionChart data={data.charts.failureReasons ?? []} variant="bars" height={196} valueLabel="failures" emptyTitle="No failed records" />
      </ChartCard>

      <ChartCard
        title="Security event categories"
        description="Where the audit activity comes from"
        tooltip="Audit records grouped by registry category: session, token, pairing, clinic context, account, authorization, verification and recovery."
        status={status}
        skeletonRows={4}
      >
        <DistributionChart data={data.charts.categories ?? []} height={180} valueLabel="records" />
      </ChartCard>

      <ChartCard
        title="Security activity by clinic"
        description="Bars coloured by the clinic's highest risk"
        tooltip="Audit record volume per clinic. Colour shows the highest risk classification observed for that clinic, not the volume."
        status={status}
        skeletonRows={4}
      >
        <DistributionChart data={data.charts.clinicActivity ?? []} variant="bars" height={196} valueLabel="records" emptyTitle="No clinic activity" />
      </ChartCard>
    </div>
  );
}