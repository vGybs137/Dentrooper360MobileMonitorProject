import { ChartCard } from "@/components/monitoring/ChartCard";
import { DetailRow } from "@/components/monitoring/DetailPanel";
import { DistributionChart } from "@/components/monitoring/DistributionChart";
import { formatNumber, formatPercent } from "@/lib/format";

/**
 * Client-side network behaviour.
 *
 * A device that is offline is not a failing backend: offline operation is a
 * supported feature, so offline samples are reported separately from failures.
 */
export function MobileNetworkCard({ data, status = "ready" }) {
  const network = data.network;

  return (
    <ChartCard
      title="Network"
      description="Client requests, distinct from backend API failures"
      tooltip="Successful, failed and timed-out client requests, latency, connection types and offline transitions. Offline is a supported mode, not an outage."
      status={status}
      skeletonRows={5}
    >
      <div className="grid gap-3 md:grid-cols-2">
        <dl>
          <DetailRow label="Observed requests">{formatNumber(network.total)}</DetailRow>
          <DetailRow label="Successful">{formatNumber(network.success)}</DetailRow>
          <DetailRow label="Failed">{formatNumber(network.failure)}</DetailRow>
          <DetailRow label="Timed out">{formatNumber(network.timeout)}</DetailRow>
          <DetailRow label="Failure rate">{network.failureRate === null ? "No samples" : formatPercent(network.failureRate, 2)}</DetailRow>
          <DetailRow label="Timeout rate">{network.timeoutRate === null ? "No samples" : formatPercent(network.timeoutRate, 2)}</DetailRow>
          <DetailRow label="Latency P50 / P95">
            {formatNumber(network.latency.p50)} / {formatNumber(network.latency.p95)} ms
          </DetailRow>
          <DetailRow label="Offline devices">{formatNumber(network.offlineDevices)}</DetailRow>
          <DetailRow label="Connectivity changes">{formatNumber(network.transitions)}</DetailRow>
        </dl>
        <DistributionChart data={network.types} height={170} valueLabel="samples" emptyTitle="No connection samples" />
      </div>
      <p className="mt-2 text-[10.5px] leading-relaxed text-muted-foreground">
        Timeouts include attempts made while the device was offline. A backend outage appears in the API module, not here, unless the client also timed out.
      </p>
    </ChartCard>
  );
}