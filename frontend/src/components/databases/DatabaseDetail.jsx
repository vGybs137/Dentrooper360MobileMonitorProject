import { DetailPanel, DetailRow, DetailSection } from "@/components/monitoring/DetailPanel";
import { StatusBadge } from "@/components/monitoring/StatusBadge";
import { TimeSeriesChart } from "@/components/monitoring/TimeSeriesChart";
import { InvestigationLinks } from "@/components/investigation/InvestigationLinks";
import { SERIES_COLORS } from "@/lib/chart-theme";
import { DB_ENGINE_LABEL, MIGRATION_STATUS_LABEL, TELEMETRY_SOURCE } from "@/lib/monitoring/contracts";
import { formatClock, formatDateTime, formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";

const HISTORY_SERIES = [
  { key: "avg", label: "Average duration", color: SERIES_COLORS.success, type: "line" },
  { key: "failed", label: "Failed", color: SERIES_COLORS.failed, type: "bar" },
];

const SOURCE_LABEL = {
  [TELEMETRY_SOURCE.SOURCE]: "Reported",
  [TELEMETRY_SOURCE.DERIVED]: "Derived",
  [TELEMETRY_SOURCE.EXTENSION]: "Extension",
  unsupported: "Unsupported",
};

/** One database: connectivity, operations, migrations and the engine's capability matrix. */
export function DatabaseDetail({ detail, onClose }) {
  const instance = detail?.instance;

  return (
    <DetailPanel
      open={Boolean(detail)}
      onOpenChange={(open) => !open && onClose()}
      title={instance ? instance.name : "Database"}
      description={instance ? DB_ENGINE_LABEL[instance.engine] : undefined}
      badge={detail ? <StatusBadge state={detail.health.state} /> : null}
    >
      {detail ? (
        <>
          <DetailSection title="Overview">
            <dl>
              <DetailRow label="Engine">{DB_ENGINE_LABEL[instance.engine]}</DetailRow>
              <DetailRow label="Clinic" mono>
                {instance.customerId ?? "Shared infrastructure"}
              </DetailRow>
              <DetailRow label="Windows service" mono>
                {instance.serviceInstanceId ?? "—"}
              </DetailRow>
              <DetailRow label="Connectivity">{instance.connected ? "Connected" : "Unreachable"}</DetailRow>
              <DetailRow label="Last check">{instance.lastCheckAt ? formatDateTime(instance.lastCheckAt) : "Never"}</DetailRow>
              <DetailRow label="Last success">{instance.lastSuccessAt ? formatDateTime(instance.lastSuccessAt) : "Never"}</DetailRow>
              <DetailRow label="Size">{formatNumber(instance.sizeGb)} GB</DetailRow>
              <DetailRow label="Query P95">{instance.connected ? `${formatNumber(instance.latencyP95Ms)} ms` : "—"}</DetailRow>
              <DetailRow label="Failed operations">{formatNumber(instance.failedOperations)}</DetailRow>
              <DetailRow label="Failed transactions">{formatNumber(instance.failedTransactions)}</DetailRow>
              <DetailRow label="Deadlocks">{instance.deadlocks}</DetailRow>
              <DetailRow label="Long-running queries">{instance.longRunningQueries}</DetailRow>
              <DetailRow label="Migration">{MIGRATION_STATUS_LABEL[instance.migrationStatus] ?? instance.migrationStatus}</DetailRow>
              <DetailRow label="Schema version" mono>
                {instance.schemaVersion ?? "—"}
              </DetailRow>
              <DetailRow label="Outbox backlog">{formatNumber(instance.outboxPending)}</DetailRow>
              <DetailRow label="Backup">{instance.backupStatus}</DetailRow>
            </dl>
            <p className="mt-2 text-[10.5px] leading-relaxed text-muted-foreground">{detail.health.reason}</p>
          </DetailSection>

          <DetailSection title="Recent operations">
            {detail.history.length > 0 ? (
              <TimeSeriesChart data={detail.history} series={HISTORY_SERIES} height={130} bucketMinutes={detail.window.bucketMinutes} showLegend={false} />
            ) : (
              <p className="text-[11.5px] text-muted-foreground">No sampled operations for this database.</p>
            )}
            <dl className="mt-2">
              <DetailRow label="Samples">{detail.latency.count}</DetailRow>
              <DetailRow label="P50 / P95 / P99">
                {formatNumber(detail.latency.p50)} / {formatNumber(detail.latency.p95)} / {formatNumber(detail.latency.p99)} ms
              </DetailRow>
              <DetailRow label="Failures">{detail.failures.length}</DetailRow>
            </dl>
          </DetailSection>

          {detail.failures.length > 0 ? (
            <DetailSection title="Recent failures">
              <ul className="space-y-1">
                {detail.failures.slice(0, 6).map((sample) => (
                  <li key={sample.id} className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="font-mono text-muted-foreground">{sample.operation}</span>
                    <span className="flex items-center gap-2">
                      <span className="text-danger">{sample.errorCode}</span>
                      <span className="tnum text-muted-foreground">{formatClock(sample.occurredAt)}</span>
                    </span>
                  </li>
                ))}
              </ul>
            </DetailSection>
          ) : null}

          <DetailSection title="Metric availability">
            <ul className="space-y-1">
              {detail.support.map((entry) => (
                <li key={entry.metric} className="flex items-center justify-between gap-2 border-b border-border/60 py-1 last:border-0">
                  <span className="text-[11.5px] text-foreground">{entry.label}</span>
                  <span
                    className={cn(
                      "rounded border px-1.5 py-0.5 text-[10px] font-medium",
                      entry.available ? "border-border bg-muted/60 text-muted-foreground" : "border-neutral/30 bg-neutral/10 text-neutral",
                    )}
                  >
                    {SOURCE_LABEL[entry.source] ?? entry.source}
                  </span>
                </li>
              ))}
            </ul>
            <p className="mt-2 text-[10.5px] leading-relaxed text-muted-foreground">
              Core databases are reached with the synchronization service's own credentials. Server-level diagnostics are unsupported there rather than estimated.
            </p>
          </DetailSection>

          <InvestigationLinks
            links={[
              instance.customerId ? { label: "Clinic dashboard", to: "/clinics/$customerId", params: { customerId: instance.customerId } } : null,
              instance.customerId ? { label: "Synchronization", to: "/monitoring/synchronization", search: { clinic: instance.customerId } } : null,
              { label: "System logs", to: "/monitoring/system-logs", search: { search: instance.name } },
            ].filter(Boolean)}
          />
        </>
      ) : null}
    </DetailPanel>
  );
}