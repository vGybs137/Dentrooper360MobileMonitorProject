import { ChartCard } from "@/components/monitoring/ChartCard";
import { DistributionChart } from "@/components/monitoring/DistributionChart";
import { formatNumber, formatPercent } from "@/lib/format";

export function ReleaseCharts({ data, status }) {
  const { charts } = data;
  return (
    <div className="grid gap-2.5 lg:grid-cols-2 xl:grid-cols-4">
      <ChartCard title="Mobile adoption" description="Share of reporting devices per version" status={status} emptyTitle="No mobile releases">
        <DistributionChart data={charts.adoption} height={190} valueLabel="devices" />
      </ChartCard>

      <ChartCard title="Error rate" description="Per release, over its own traffic" status={status} emptyTitle="No releases">
        <DistributionChart data={charts.errorRate} variant="bars" height={190} valueLabel="error rate" />
      </ChartCard>

      <ChartCard title="Crash-free sessions" description="Mobile releases only" status={status} emptyTitle="No mobile releases">
        <DistributionChart data={charts.crashFree} variant="bars" height={190} valueLabel="crash-free" />
      </ChartCard>

      <ChartCard title="Startup P95" description="Cold start per mobile release" status={status} emptyTitle="No mobile releases">
        <DistributionChart data={charts.startup} variant="bars" height={190} valueLabel="ms" />
      </ChartCard>

      <ChartCard
        className="lg:col-span-2 xl:col-span-4"
        title="Detected regressions"
        description="Threshold shifts with a minimum sample size. Sample size and method are stated for every verdict."
        status={status}
        emptyTitle="No regressions detected"
        footer={`${data.summary.detected} detected · ${data.summary.insufficient} awaiting samples · ${formatNumber(data.summary.total)} releases tracked`}
      >
        <div className="divide-y divide-border/60">
          {data.regressions.detected.slice(0, 6).map((regression) => (
            <div key={regression.id} className="flex flex-wrap items-center justify-between gap-2 py-1.5 text-[11.5px]">
              <span className="min-w-0 flex-1 truncate text-foreground">{regression.metric}</span>
              <span className="text-[11px] text-muted-foreground">{regression.component}</span>
              <span className="tnum text-[11px] text-muted-foreground">
                {formatNumber(Math.round(regression.baseline ?? 0))} → {formatNumber(Math.round(regression.observed ?? 0))}
              </span>
              <span className="tnum font-medium text-danger">
                {regression.percentageChange === null ? "—" : `${regression.percentageChange > 0 ? "+" : ""}${formatPercent(regression.percentageChange, 1)}`}
              </span>
            </div>
          ))}
          {data.regressions.detected.length === 0 ? <p className="py-2 text-[11px] text-muted-foreground">Every monitored metric is inside its threshold.</p> : null}
        </div>
      </ChartCard>
    </div>
  );
}