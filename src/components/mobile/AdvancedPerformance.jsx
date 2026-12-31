import { Link } from "@tanstack/react-router";
import { ChartCard } from "@/components/monitoring/ChartCard";
import { KpiGrid } from "@/components/overview/KpiGrid";
import { TimeSeriesChart } from "@/components/monitoring/TimeSeriesChart";
import { CHART_COLORS } from "@/lib/chart-theme";
import { formatNumber, formatPercent } from "@/lib/format";
import { cn } from "@/lib/utils";

/** Rendering performance: local frame cost, never network or backend latency. */
export function RenderingPerformance({ data, status }) {
  const { rendering } = data;
  return (
    <div className="space-y-2.5">
      <KpiGrid kpis={rendering.kpis} />
      <div className="grid gap-2.5 xl:grid-cols-2">
        <ChartCard
          title="Frame time and memory"
          description="P95 frame duration against resident memory"
          status={status}
          emptyTitle="No rendering samples"
          bodyClassName="pb-2"
        >
          <TimeSeriesChart
            data={data.trend}
            bucketMinutes={data.range.bucketMinutes}
            height={190}
            series={[
              { key: "frameMs", label: "P95 frame (ms)", color: CHART_COLORS.amber },
              { key: "memoryMb", label: "P95 memory (MB)", color: CHART_COLORS.violet },
            ]}
          />
        </ChartCard>

        <ChartCard
          title="Refresh rates"
          description="Each device is measured against its own frame budget"
          status={status}
          emptyTitle="No rendering samples"
          footer={data.note}
        >
          <table className="w-full text-[11.5px]">
            <thead>
              <tr className="border-b border-border text-[10.5px] uppercase tracking-[0.06em] text-muted-foreground">
                <th className="py-1.5 text-left font-medium">Refresh</th>
                <th className="py-1.5 text-right font-medium">Budget</th>
                <th className="py-1.5 text-right font-medium">P95 frame</th>
                <th className="py-1.5 text-right font-medium">P95 fps</th>
                <th className="py-1.5 text-right font-medium">Slow frames</th>
                <th className="py-1.5 text-right font-medium">Samples</th>
              </tr>
            </thead>
            <tbody>
              {rendering.byRefreshRate.map((row) => (
                <tr key={row.refreshRateHz} className="border-b border-border/60 last:border-0">
                  <td className="py-1.5 text-foreground">{row.refreshRateHz} Hz</td>
                  <td className="tnum py-1.5 text-right text-muted-foreground">{row.budgetMs} ms</td>
                  <td className={cn("tnum py-1.5 text-right", row.p95FrameMs > row.budgetMs * 1.2 ? "text-warning" : "text-foreground")}>{row.p95FrameMs} ms</td>
                  <td className="tnum py-1.5 text-right text-foreground">{row.p95Fps}</td>
                  <td className="tnum py-1.5 text-right text-muted-foreground">{row.slowFramePct === null ? "—" : formatPercent(row.slowFramePct, 1)}</td>
                  <td className="tnum py-1.5 text-right text-muted-foreground">{formatNumber(row.samples)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </ChartCard>
      </div>
    </div>
  );
}

/** Application resource usage. Battery and energy profiling stay unsupported. */
export function ResourceUsage({ data, status }) {
  const { resources } = data;
  return (
    <div className="space-y-2.5">
      <KpiGrid kpis={resources.kpis} />
      <ChartCard
        title="Resource usage"
        description="Memory, peak memory and CPU reported by the application process"
        status={status}
        emptyTitle="No resource samples"
        footer="Battery and energy profiling is unsupported: platform APIs do not report reliable per-application consumption, so no figure is invented."
      >
        <div className="grid gap-2 text-[11.5px] md:grid-cols-3">
          <div className="rounded border border-border/70 p-2.5">
            <p className="text-[10.5px] uppercase tracking-[0.06em] text-muted-foreground">Samples</p>
            <p className="tnum mt-0.5 text-foreground">{formatNumber(resources.samples)}</p>
          </div>
          <div className="rounded border border-border/70 p-2.5">
            <p className="text-[10.5px] uppercase tracking-[0.06em] text-muted-foreground">Pressure events</p>
            <p className="tnum mt-0.5 text-foreground">{formatNumber(resources.pressureEvents)}</p>
          </div>
          <div className="rounded border border-border/70 p-2.5">
            <p className="text-[10.5px] uppercase tracking-[0.06em] text-muted-foreground">Terminations</p>
            <p className="tnum mt-0.5 text-foreground">{formatNumber(resources.terminations)}</p>
          </div>
        </div>
      </ChartCard>
    </div>
  );
}

/** Feature-level performance, including the proposed calendar instrumentation. */
export function FeaturePerformance({ data, status }) {
  const { features } = data;
  return (
    <div className="grid gap-2.5 xl:grid-cols-2">
      <ChartCard title="Feature performance" description="P50, P95 and P99 duration per module" status={status} emptyTitle="No feature samples">
        <table className="w-full text-[11.5px]">
          <thead>
            <tr className="border-b border-border text-[10.5px] uppercase tracking-[0.06em] text-muted-foreground">
              <th className="py-1.5 text-left font-medium">Module</th>
              <th className="py-1.5 text-right font-medium">P50</th>
              <th className="py-1.5 text-right font-medium">P95</th>
              <th className="py-1.5 text-right font-medium">P99</th>
              <th className="py-1.5 text-right font-medium">Samples</th>
            </tr>
          </thead>
          <tbody>
            {features.rows.map((row) => (
              <tr key={row.module} className="border-b border-border/60 last:border-0">
                <td className="py-1.5 text-foreground">{row.label}</td>
                <td className="tnum py-1.5 text-right text-muted-foreground">{formatNumber(row.p50)} ms</td>
                <td className="tnum py-1.5 text-right text-foreground">{formatNumber(row.p95)} ms</td>
                <td className="tnum py-1.5 text-right text-muted-foreground">{formatNumber(row.p99)} ms</td>
                <td className={cn("tnum py-1.5 text-right", row.insufficient ? "text-warning" : "text-muted-foreground")}>
                  {row.insufficient ? `${formatNumber(row.samples)} · insufficient` : formatNumber(row.samples)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </ChartCard>

      <ChartCard
        title="Calendar instrumentation"
        description="Proposed measurements: rendering, scrolling and page preparation"
        status={status}
        emptyTitle="No calendar samples"
        footer="These are proposed instrumentation requirements, not existing production metrics. No appointment content or patient information is collected."
      >
        <div className="grid grid-cols-2 gap-2 text-[11.5px]">
          {[
            ["Initial render P95", `${formatNumber(features.calendar.initialRenderP95)} ms`],
            ["Page preparation P95", `${formatNumber(features.calendar.pagePreparationP95)} ms`],
            ["Appointment render P95", `${formatNumber(features.calendar.appointmentRenderP95)} ms`],
            ["Horizontal scroll P95", `${features.calendar.horizontalScrollP95} ms`],
            ["Vertical scroll P95", `${features.calendar.verticalScrollP95} ms`],
            ["Dropped frames", formatNumber(features.calendar.droppedFramesAvg)],
            ["Highest density", features.calendar.densityMax === null ? "—" : `${formatNumber(features.calendar.densityMax)} appointments`],
            ["Samples", features.calendar.insufficient ? `${formatNumber(features.calendar.samples)} · insufficient` : formatNumber(features.calendar.samples)],
          ].map(([label, value]) => (
            <div key={label} className="rounded border border-border/70 p-2">
              <p className="text-[10.5px] uppercase tracking-[0.06em] text-muted-foreground">{label}</p>
              <p className="tnum mt-0.5 text-foreground">{value}</p>
            </div>
          ))}
        </div>
        <Link to="/monitoring/crashes" className="mt-2 inline-block text-[11px] text-primary hover:underline">
          Crash monitoring
        </Link>
      </ChartCard>
    </div>
  );
}