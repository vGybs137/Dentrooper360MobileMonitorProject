import { ChartCard } from "@/components/monitoring/ChartCard";
import { DistributionChart } from "@/components/monitoring/DistributionChart";
import { TimeSeriesChart } from "@/components/monitoring/TimeSeriesChart";
import { CHART_COLORS } from "@/lib/chart-theme";

export function UsageCharts({ data, status }) {
  const { charts } = data;
  return (
    <div className="grid gap-2.5 lg:grid-cols-2 xl:grid-cols-4">
      <ChartCard
        className="lg:col-span-2"
        title="Active users and devices"
        description="Daily distinct counts over pseudonymous identifiers"
        status={status}
        emptyTitle="No usage recorded"
        bodyClassName="pb-2"
      >
        <TimeSeriesChart
          data={charts.daily}
          bucketMinutes={1440}
          height={200}
          series={[
            { key: "activeUsers", label: "Active users", color: CHART_COLORS.blue },
            { key: "activeDevices", label: "Active devices", color: CHART_COLORS.teal },
            { key: "sessions", label: "Sessions", color: CHART_COLORS.violet },
          ]}
        />
      </ChartCard>

      <ChartCard title="Feature usage" description="Sessions touching each module" status={status} emptyTitle="No feature usage">
        <DistributionChart data={charts.moduleMix} height={200} valueLabel="sessions" />
      </ChartCard>

      <ChartCard title="Platform" description="Active devices by platform" status={status} emptyTitle="No platform data">
        <DistributionChart data={charts.platformMix} height={200} valueLabel="devices" />
      </ChartCard>

      <ChartCard className="lg:col-span-2" title="Offline usage" description="Sessions serving reads from the local database" status={status} emptyTitle="No sessions" bodyClassName="pb-2">
        <TimeSeriesChart
          data={charts.daily}
          bucketMinutes={1440}
          height={180}
          series={[
            { key: "sessions", label: "Sessions", color: CHART_COLORS.blue },
            { key: "offline", label: "Offline sessions", color: CHART_COLORS.amber },
          ]}
        />
      </ChartCard>

      <ChartCard title="Version adoption" description="Devices per mobile release" status={status} emptyTitle="No releases">
        <DistributionChart data={charts.versionMix} variant="bars" height={180} valueLabel="devices" />
      </ChartCard>
    </div>
  );
}