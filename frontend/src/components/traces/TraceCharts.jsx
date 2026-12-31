import { ChartCard } from "@/components/monitoring/ChartCard";
import { DistributionChart } from "@/components/monitoring/DistributionChart";
import { TimeSeriesChart } from "@/components/monitoring/TimeSeriesChart";
import { CHART_COLORS } from "@/lib/chart-theme";
import { formatDuration, formatNumber } from "@/lib/format";

export function TraceCharts({ data, status }) {
  const { charts } = data;
  return (
    <div className="grid gap-2.5 lg:grid-cols-2 xl:grid-cols-4">
      <ChartCard title="Traces by operation" description="Operations captured in the window" status={status} emptyTitle="No traces in this range">
        <DistributionChart data={charts.operationMix} variant="bars" height={200} valueLabel="traces" />
      </ChartCard>

      <ChartCard title="Trace status" description="Completed, failed and partially captured" status={status} emptyTitle="No traces in this range">
        <DistributionChart data={charts.statusMix} height={200} valueLabel="traces" />
      </ChartCard>

      <ChartCard title="Duration" description="P50 and P95 wall-clock duration" status={status} emptyTitle="No traces in this range" bodyClassName="pb-2">
        <TimeSeriesChart
          data={charts.trend}
          bucketMinutes={data.range.bucketMinutes}
          height={200}
          valueFormatter={(value) => formatDuration(value)}
          series={[
            { key: "p95", label: "P95", color: CHART_COLORS.amber },
            { key: "p50", label: "P50", color: CHART_COLORS.teal },
          ]}
        />
      </ChartCard>

      <ChartCard title="Failed span codes" description="Error codes on failed spans" status={status} emptyTitle="No failed spans">
        <DistributionChart data={charts.errorCodes} variant="bars" height={200} valueLabel="spans" />
      </ChartCard>

      <ChartCard
        className="lg:col-span-2 xl:col-span-4"
        title="Slowest traces"
        description="Highest wall-clock duration. Total duration is the span from the earliest start to the latest span end, never the sum of spans."
        status={status}
        emptyTitle="No traces in this range"
      >
        <div className="divide-y divide-border/60">
          {charts.slowest.map((trace) => (
            <div key={trace.traceId} className="flex flex-wrap items-center justify-between gap-2 py-1.5 text-[11.5px]">
              <span className="font-mono text-[11px] text-muted-foreground">{trace.traceId}</span>
              <span className="min-w-0 flex-1 truncate text-foreground">{trace.operation}</span>
              <span className="tnum text-muted-foreground">{formatNumber(trace.spanCount)} spans</span>
              <span className="tnum font-medium text-foreground">{formatDuration(trace.durationMs)}</span>
            </div>
          ))}
        </div>
      </ChartCard>
    </div>
  );
}