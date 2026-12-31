import { ChartCard } from "@/components/monitoring/ChartCard";
import { DistributionChart } from "@/components/monitoring/DistributionChart";
import { TimeSeriesChart } from "@/components/monitoring/TimeSeriesChart";
import { CHART_COLORS } from "@/lib/chart-theme";

export function CrashCharts({ data, status }) {
  const { charts, summary } = data;
  return (
    <div className="grid gap-2.5 lg:grid-cols-2 xl:grid-cols-4">
      <ChartCard
        className="lg:col-span-2"
        title="Crash trend"
        description="Native crashes and JavaScript errors kept separate, with a combined stability line"
        status={status}
        emptyTitle="No crashes in this range"
        bodyClassName="pb-2"
      >
        <TimeSeriesChart
          data={charts.trend}
          bucketMinutes={data.range.bucketMinutes}
          height={200}
          series={[
            { key: "crashes", label: "Native crashes", color: CHART_COLORS.red },
            { key: "jsErrors", label: "JavaScript errors", color: CHART_COLORS.amber },
            { key: "combined", label: "Combined", color: CHART_COLORS.slate },
          ]}
        />
      </ChartCard>

      <ChartCard title="Crash category" description="Native crash types in the window" status={status} emptyTitle="No crashes in this range">
        <DistributionChart data={charts.byCategory} height={200} valueLabel="crashes" />
      </ChartCard>

      <ChartCard title="Platform" description="Android and iOS crash distribution" status={status} emptyTitle="No crashes in this range">
        <DistributionChart data={charts.byPlatform} height={200} valueLabel="crashes" />
      </ChartCard>

      <ChartCard title="Application version" description="Crashes per release" status={status} emptyTitle="No crashes in this range">
        <DistributionChart data={charts.byVersion} variant="bars" height={190} valueLabel="crashes" />
      </ChartCard>

      <ChartCard title="Symbolication" description="Whether stacks could be resolved" status={status} emptyTitle="No crashes in this range">
        <DistributionChart data={charts.bySymbolication} variant="bars" height={190} valueLabel="crashes" />
      </ChartCard>

      <ChartCard
        className="lg:col-span-2"
        title="Stability"
        description="Native crashes stay separate from JavaScript runtime errors while sharing one stability picture"
        status={status}
        emptyTitle="No stability events in this range"
        footer={`${summary.newGroups} new groups · ${summary.recurringGroups} recurring · ${summary.pendingUpload} reports awaiting upload`}
      >
        <DistributionChart data={charts.stability} variant="bars" height={160} valueLabel="events" />
      </ChartCard>
    </div>
  );
}