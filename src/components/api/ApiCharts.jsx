import { ChartCard } from "@/components/monitoring/ChartCard";
import { DistributionChart } from "@/components/monitoring/DistributionChart";
import { TimeSeriesChart } from "@/components/monitoring/TimeSeriesChart";
import { CHART_COLORS } from "@/lib/chart-theme";
import { formatCompact, formatNumber } from "@/lib/format";

const TRAFFIC_SERIES = [
  { key: "requests", label: "Requests", color: CHART_COLORS.blue, type: "area" },
  { key: "server", label: "5xx", color: CHART_COLORS.red, type: "line" },
  { key: "rateLimited", label: "429", color: CHART_COLORS.amber, type: "line" },
];

const LATENCY_SERIES = [
  { key: "p50", label: "P50", color: CHART_COLORS.green, type: "line" },
  { key: "p95", label: "P95", color: CHART_COLORS.amber, type: "line" },
  { key: "p99", label: "P99", color: CHART_COLORS.red, type: "line" },
];

/** API traffic, latency and distributions. */
export function ApiCharts({ data, status = "ready" }) {
  const bucket = data.range.bucketMinutes;
  return (
    <div className="grid gap-2.5 xl:grid-cols-2">
      <ChartCard
        title="Request volume"
        description={`${formatCompact(data.summary.totalRequests)} requests in ${data.range.label}`}
        tooltip="Requests per bucket, with 5xx and 429 responses overlaid. Summed from the same series the KPIs read."
        status={status}
        skeletonRows={5}
      >
        <TimeSeriesChart data={data.charts.traffic} series={TRAFFIC_SERIES} bucketMinutes={bucket} />
      </ChartCard>

      <ChartCard
        title="Response latency"
        description={`P50 ${formatNumber(data.summary.p50)} ms · P95 ${formatNumber(data.summary.p95)} ms`}
        tooltip="Percentiles from raw request samples per endpoint. A global percentile is never averaged from endpoint percentiles."
        status={status}
        skeletonRows={5}
      >
        <TimeSeriesChart data={data.charts.latency} series={LATENCY_SERIES} bucketMinutes={bucket} valueFormatter={(value) => `${formatNumber(value)} ms`} />
      </ChartCard>

      <ChartCard
        title="HTTP status distribution"
        description="4xx is not automatically a backend failure"
        tooltip="401, 403 and 429 are classified separately from client errors, and only 5xx counts as a server-side failure."
        status={status}
        skeletonRows={4}
      >
        <DistributionChart data={data.charts.statusMix} height={196} valueLabel="responses" emptyTitle="No responses in range" />
      </ChartCard>

      <ChartCard title="Requests by method" description="Share of total volume" tooltip="Volume split across HTTP methods for the selected window." status={status} skeletonRows={4}>
        <DistributionChart data={data.charts.methodMix} height={180} valueLabel="requests" />
      </ChartCard>

      <ChartCard title="Requests by source component" description="Mobile, Windows services and authorized clients" tooltip="Which client produced the traffic. Distinguishing sources is what makes a mobile-only failure visible." status={status} skeletonRows={4}>
        <DistributionChart data={data.charts.sourceMix} variant="bars" height={180} valueLabel="requests" />
      </ChartCard>

      <ChartCard title="Highest-traffic endpoints" description="Top routes by request count" tooltip="Requests per normalized route. Routes are templates: no identifiers or query strings." status={status} skeletonRows={4}>
        <DistributionChart data={data.charts.topTraffic} variant="bars" height={196} valueLabel="requests" />
      </ChartCard>

      <ChartCard title="Errors by endpoint" description="Server errors per route" tooltip="5xx responses per endpoint in the window." status={status} skeletonRows={4}>
        <DistributionChart data={data.charts.errorsByEndpoint} variant="bars" height={196} valueLabel="errors" emptyTitle="No server errors" />
      </ChartCard>

      <ChartCard title="Slowest endpoints" description="Ranked by P95 duration" tooltip="Each endpoint's own P95. These values are not used to compute the global percentiles." status={status} skeletonRows={4}>
        <DistributionChart data={data.charts.slowest} variant="bars" height={196} valueLabel="ms" />
      </ChartCard>
    </div>
  );
}