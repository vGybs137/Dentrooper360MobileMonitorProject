import { ChartCard } from "@/components/monitoring/ChartCard";
import { DistributionChart } from "@/components/monitoring/DistributionChart";
import { TimeSeriesChart } from "@/components/monitoring/TimeSeriesChart";
import { SERIES_COLORS } from "@/lib/chart-theme";
import { formatCompact } from "@/lib/format";

const AUTH_SERIES = [
  { key: "success", label: "Successful sign-ins", color: SERIES_COLORS.authSuccess, type: "bar" },
  { key: "failure", label: "Failed attempts", color: SERIES_COLORS.authFailure, type: "bar" },
];

export function AuthSecuritySection({ charts, range, status = "ready" }) {
  const auth = charts.authActivity ?? [];
  const failures = auth.reduce((sum, point) => sum + point.failure, 0);

  return (
    <div className="grid gap-2.5 xl:grid-cols-2">
      <ChartCard
        title="Authentication activity"
        description={`${formatCompact(failures)} failed attempts in range`}
        tooltip="Sign-in, refresh and MFA outcomes recorded by the authentication service. Only synthetic user identifiers are stored."
        status={status}
        skeletonRows={5}
      >
        <TimeSeriesChart data={auth} series={AUTH_SERIES} stacked bucketMinutes={range.bucketMinutes} />
      </ChartCard>

      <ChartCard
        title="Error distribution by component"
        description="Where errors originate in the selected range"
        tooltip="Error counts grouped by the component that produced them. Useful for deciding which part of the stack to inspect first."
        status={status}
        skeletonRows={4}
      >
        <DistributionChart data={charts.errorDistribution ?? []} variant="bars" height={196} valueLabel="errors" />
      </ChartCard>
    </div>
  );
}