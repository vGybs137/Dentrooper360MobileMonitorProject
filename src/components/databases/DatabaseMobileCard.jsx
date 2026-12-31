import { ChartCard } from "@/components/monitoring/ChartCard";
import { DetailRow } from "@/components/monitoring/DetailPanel";
import { formatNumber } from "@/lib/format";

/**
 * Mobile SQLite, aggregated across devices.
 *
 * Individual local databases are summarised, never browsed: no clinical record
 * is exposed anywhere in this console.
 */
export function DatabaseMobileCard({ data, status = "ready" }) {
  const mobile = data.mobile;

  return (
    <ChartCard
      title="Mobile SQLite"
      description="Aggregated across devices · no record browsing"
      tooltip="Initialization, size, schema version, migrations, query duration, failures and pending changes reported by the mobile application."
      status={status}
      skeletonRows={5}
    >
      {mobile.devices === 0 ? (
        <p className="text-[11.5px] text-muted-foreground">No devices in the selected scope.</p>
      ) : (
        <dl>
          <DetailRow label="Devices">{formatNumber(mobile.devices)}</DetailRow>
          <DetailRow label="Initialized">
            {formatNumber(mobile.initialized)} of {formatNumber(mobile.devices)}
          </DetailRow>
          <DetailRow label="Schema version" mono>
            {mobile.schemaVersion ?? "—"}
          </DetailRow>
          <DetailRow label="Migrations failed">{formatNumber(mobile.failed)}</DetailRow>
          <DetailRow label="Migrations pending">{formatNumber(mobile.pending)}</DetailRow>
          <DetailRow label="Average size">{formatNumber(mobile.avgSizeMb)} MB</DetailRow>
          <DetailRow label="Query P50">{formatNumber(mobile.queryP50Ms)} ms</DetailRow>
          <DetailRow label="Failed operations">{formatNumber(mobile.failures)}</DetailRow>
          <DetailRow label="Pending local changes">{formatNumber(mobile.pendingChanges)}</DetailRow>
          <DetailRow label="Total local storage">{formatNumber(mobile.totalSizeMb)} MB</DetailRow>
        </dl>
      )}
    </ChartCard>
  );
}