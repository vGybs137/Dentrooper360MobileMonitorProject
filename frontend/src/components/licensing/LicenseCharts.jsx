import { ChartCard } from "@/components/monitoring/ChartCard";
import { DistributionChart } from "@/components/monitoring/DistributionChart";
import { TimeSeriesChart } from "@/components/monitoring/TimeSeriesChart";
import { CHART_COLORS } from "@/lib/chart-theme";
import { formatNumber } from "@/lib/format";

const ACTIVITY_SERIES = [
  { key: "validations", label: "Evaluations", color: CHART_COLORS.blue, type: "bar" },
  { key: "failures", label: "Ineligible", color: CHART_COLORS.red, type: "bar" },
];

/** Eligibility mix, failure reasons and validation activity. */
export function LicenseCharts({ data, status = "ready" }) {
  return (
    <div className="grid gap-2.5 xl:grid-cols-2">
      <ChartCard
        title="Eligibility by clinic"
        description={`${data.summary.eligible} of ${data.summary.clinics} clinics eligible`}
        tooltip="Latest eligibility evaluation per clinic. Unknown means no successful evaluation exists; it is never treated as eligible."
        status={status}
        skeletonRows={4}
      >
        <DistributionChart data={data.charts.eligibility} height={190} valueLabel="clinics" emptyTitle="No licensing records" />
      </ChartCard>

      <ChartCard
        title="Validation activity"
        description={`${formatNumber(data.summary.validations)} evaluations in ${data.range.label}`}
        tooltip="Eligibility evaluations performed by the Windows synchronization service, with ineligible results overlaid."
        status={status}
        skeletonRows={4}
      >
        <TimeSeriesChart data={data.charts.activity} series={ACTIVITY_SERIES} stacked bucketMinutes={data.range.bucketMinutes} />
      </ChartCard>

      <ChartCard title="Failure reasons" description="Sanitized reason from the service" tooltip="Reasons come from a closed allowlist reported by the service, never from free text." status={status} skeletonRows={4}>
        <DistributionChart data={data.charts.reasons} variant="bars" height={180} valueLabel="evaluations" emptyTitle="No licensing failures" />
      </ChartCard>

      <ChartCard title="Clinics with failures" description="Ineligible evaluations per clinic" tooltip="Clinics whose evaluations returned ineligible in the selected window." status={status} skeletonRows={4}>
        <DistributionChart data={data.charts.byClinic} variant="bars" height={180} valueLabel="failures" emptyTitle="No clinic failures" />
      </ChartCard>
    </div>
  );
}