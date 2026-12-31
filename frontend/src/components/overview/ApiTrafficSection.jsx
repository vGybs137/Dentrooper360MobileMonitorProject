import { ChartCard } from "@/components/monitoring/ChartCard";
import { TimeSeriesChart } from "@/components/monitoring/TimeSeriesChart";
import { SERIES_COLORS } from "@/lib/chart-theme";
import { formatCompact, formatNumber, formatPercent } from "@/lib/format";

const REQUEST_SERIES = [
  { key: "requests", label: "Requests", color: SERIES_COLORS.requests, type: "area" },
  { key: "errors", label: "Server errors", color: SERIES_COLORS.errors, type: "line" },
];

const LATENCY_SERIES = [
  { key: "p50", label: "P50", color: SERIES_COLORS.p50, type: "line" },
  { key: "p95", label: "P95", color: SERIES_COLORS.p95, type: "line" },
  { key: "p99", label: "P99", color: SERIES_COLORS.p99, type: "line" },
];

export function ApiTrafficSection({ charts, range, status = "ready" }) {
  const requests = charts.apiRequests ?? [];
  const totalRequests = requests.reduce((sum, point) => sum + point.requests, 0);
  const totalErrors = requests.reduce((sum, point) => sum + point.errors, 0);
  const errorRate = totalRequests > 0 ? (totalErrors / totalRequests) * 100 : 0;

  return (
    <div className="grid gap-2.5 xl:grid-cols-2">
      <ChartCard
        title="API request volume"
        description={`${formatCompact(totalRequests)} requests · ${formatPercent(errorRate, 2)} server errors`}
        tooltip="Requests handled by the ASP.NET Core backend API per bucket, with server errors (5xx) overlaid."
        status={status}
        skeletonRows={5}
      >
        <TimeSeriesChart data={requests} series={REQUEST_SERIES} bucketMinutes={range.bucketMinutes} />
      </ChartCard>

      <ChartCard
        title="API response latency"
        description="Response time percentiles in milliseconds"
        tooltip="P50, P95 and P99 response times. P99 exposes tail latency that averages hide."
        status={status}
        skeletonRows={5}
      >
        <TimeSeriesChart
          data={charts.apiLatency ?? []}
          series={LATENCY_SERIES}
          bucketMinutes={range.bucketMinutes}
          yTickFormatter={(value) => `${value}`}
          valueFormatter={(value) => `${formatNumber(value)} ms`}
        />
      </ChartCard>
    </div>
  );
}