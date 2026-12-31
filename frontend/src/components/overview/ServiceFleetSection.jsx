import { ChartCard } from "@/components/monitoring/ChartCard";
import { DistributionChart } from "@/components/monitoring/DistributionChart";

export function ServiceFleetSection({ charts, status = "ready" }) {
  const rows = charts.serviceHealth ?? [];
  const unreachable = rows.find((row) => row.key === "unreachable")?.count ?? 0;
  const degraded = rows.find((row) => row.key === "degraded")?.count ?? 0;
  const total = rows.reduce((sum, row) => sum + row.count, 0);
  const resolvedStatus = status === "ready" && total === 0 ? "unavailable" : status;

  return (
    <ChartCard
      title="Windows service health"
      description={total === 0 ? "No service telemetry for this scope" : `${unreachable} unreachable · ${degraded} degraded`}
      tooltip="Heartbeat state of every Windows synchronization service installed in customer infrastructure."
      status={resolvedStatus}
      unavailableMessage="No Windows service instances reported telemetry for the selected scope."
      skeletonRows={4}
    >
      <DistributionChart data={rows} variant="donut" height={172} valueLabel="services" />
    </ChartCard>
  );
}