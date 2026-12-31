import { ChartCard } from "@/components/monitoring/ChartCard";
import { TimeSeriesChart } from "@/components/monitoring/TimeSeriesChart";
import { CHART_COLORS } from "@/lib/chart-theme";
import { formatDuration, formatNumber } from "@/lib/format";

export function TelemetryCharts({ data, status }) {
  return (
    <div className="grid gap-2.5 lg:grid-cols-2">
      <ChartCard
        title="Ingestion volume"
        description="Accepted, rejected and dropped events"
        status={status}
        emptyTitle="No ingestion telemetry"
        bodyClassName="pb-2"
      >
        <TimeSeriesChart
          data={data.series}
          bucketMinutes={1}
          height={200}
          series={[
            { key: "accepted", label: "Accepted", color: CHART_COLORS.green },
            { key: "rejected", label: "Rejected", color: CHART_COLORS.amber },
            { key: "dropped", label: "Dropped", color: CHART_COLORS.red },
          ]}
        />
      </ChartCard>

      <ChartCard
        title="Backlog and delivery delay"
        description="Queued events and the gap between event time and receipt"
        status={status}
        emptyTitle="No ingestion telemetry"
        bodyClassName="pb-2"
      >
        <TimeSeriesChart
          data={data.series}
          bucketMinutes={1}
          height={200}
          valueFormatter={(value) => formatNumber(value)}
          series={[
            { key: "backlog", label: "Pending backlog", color: CHART_COLORS.violet },
            { key: "deliveryDelayMs", label: "Delivery delay (ms)", color: CHART_COLORS.amber },
          ]}
        />
      </ChartCard>

      <ChartCard title="Processing latency" description="Receipt to processing acknowledgement" status={status} emptyTitle="No ingestion telemetry" bodyClassName="pb-2">
        <TimeSeriesChart
          data={data.series}
          bucketMinutes={1}
          height={180}
          valueFormatter={(value) => formatDuration(value)}
          series={[{ key: "latencyMs", label: "Latency", color: CHART_COLORS.teal }]}
        />
      </ChartCard>

      <ChartCard title="Duplicates and events per second" description="Re-delivery and throughput" status={status} emptyTitle="No ingestion telemetry" bodyClassName="pb-2">
        <TimeSeriesChart
          data={data.series}
          bucketMinutes={1}
          height={180}
          series={[
            { key: "duplicate", label: "Duplicate events", color: CHART_COLORS.violet },
            { key: "eventsPerSecond", label: "Events / second", color: CHART_COLORS.blue },
          ]}
        />
      </ChartCard>
    </div>
  );
}