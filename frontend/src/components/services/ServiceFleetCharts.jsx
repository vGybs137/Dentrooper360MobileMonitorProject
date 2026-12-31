import { ChartCard } from "@/components/monitoring/ChartCard";
import { DistributionChart } from "@/components/monitoring/DistributionChart";

/** Fleet health and version spread. */
export function ServiceFleetCharts({ data, status = "ready" }) {
  return (
    <div className="grid gap-2.5 xl:grid-cols-2">
      <ChartCard
        title="Fleet health distribution"
        description="Heartbeat-derived state per installation"
        tooltip="Instances grouped by health state. Unknown means no telemetry was received and is never treated as healthy."
        status={status}
        skeletonRows={4}
      >
        <DistributionChart data={data.charts.health ?? []} height={180} valueLabel="instances" />
      </ChartCard>

      <ChartCard
        title="Installed versions"
        description="Version spread across the fleet"
        tooltip="Installations grouped by service version. Outdated versions are the usual source of synchronization drift."
        status={status}
        skeletonRows={4}
      >
        <DistributionChart data={data.charts.versions ?? []} variant="bars" height={180} valueLabel="instances" emptyTitle="No versions reported" />
      </ChartCard>
    </div>
  );
}