import { ChartCard } from "@/components/monitoring/ChartCard";
import { DistributionChart } from "@/components/monitoring/DistributionChart";
import { TimeSeriesChart } from "@/components/monitoring/TimeSeriesChart";
import { CHART_COLORS } from "@/lib/chart-theme";
import { formatCompact } from "@/lib/format";

const GROWTH_SERIES = [
  { key: "remote", label: "Remote outbox pending", color: CHART_COLORS.amber, type: "area" },
  { key: "core", label: "Core outbox pending", color: CHART_COLORS.violet, type: "area" },
];

/** Backlog trend plus queue splits by clinic, entity and operation. */
export function OutboxCharts({ data, status = "ready" }) {
  const summary = data.summary.combined;
  const growth = data.charts.growth ?? [];
  const last = growth[growth.length - 1];
  const growthTrend = summary.growthDelta > 0 ? "growing" : summary.growthDelta < 0 ? "draining" : "flat";

  return (
    <div className="space-y-2.5">
      <ChartCard
        title="Backlog trend"
        description={`${formatCompact(summary.pending)} pending · ${growthTrend} over the window`}
        tooltip="Total pending records in both outboxes over the recorded history window. Growth means records arrive faster than the services drain them."
        status={status}
        skeletonRows={5}
        actions={<span className="tnum text-[11px] text-muted-foreground">{last ? `${formatCompact(last.remote + last.core)} now` : ""}</span>}
      >
        <TimeSeriesChart data={growth} series={GROWTH_SERIES} bucketMinutes={data.range.bucketMinutes} />
      </ChartCard>

      <div className="grid gap-2.5 xl:grid-cols-3">
        <ChartCard
          title="Queue size by clinic"
          description="Combined pending per clinic"
          tooltip="Pending records in both outboxes per clinic. Drill into a clinic to see its queues in context."
          status={status}
          skeletonRows={4}
        >
          <DistributionChart data={data.charts.byClinic ?? []} variant="bars" height={200} valueLabel="records" emptyTitle="No backlog" />
        </ChartCard>

        <ChartCard
          title="Queue size by entity"
          description="Pending records per entity category"
          tooltip="Pending records grouped by the entity category they carry. Aggregated counts only — no record contents are ever exposed."
          status={status}
          skeletonRows={4}
        >
          <DistributionChart data={(data.charts.byEntity ?? []).slice(0, 10)} variant="bars" height={200} valueLabel="records" emptyTitle="No backlog" />
        </ChartCard>

        <ChartCard
          title="Queue size by operation"
          description="Create, update and delete"
          tooltip="Pending records grouped by the operation that produced them, across both outboxes."
          status={status}
          skeletonRows={4}
        >
          <DistributionChart data={data.charts.byOperation ?? []} height={200} valueLabel="records" emptyTitle="No backlog" />
        </ChartCard>
      </div>
    </div>
  );
}