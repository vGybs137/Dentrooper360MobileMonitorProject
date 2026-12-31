import { DetailPanel, DetailRow, DetailSection } from "@/components/monitoring/DetailPanel";
import { SeverityBadge } from "@/components/monitoring/SeverityBadge";
import { InvestigationLinks } from "@/components/investigation/InvestigationLinks";
import { LOG_SOURCE_LABEL } from "@/lib/monitoring/contracts";
import { formatClock, formatDateTime } from "@/lib/format";

/** One structured log entry with expandable metadata and related records. */
export function LogDetail({ detail, onClose }) {
  const log = detail?.log;

  return (
    <DetailPanel
      open={Boolean(detail)}
      onOpenChange={(open) => !open && onClose()}
      title={log ? log.id : "Log entry"}
      description={log ? LOG_SOURCE_LABEL[log.source] ?? log.source : undefined}
      badge={log ? <SeverityBadge severity={log.severity} /> : null}
    >
      {detail ? (
        <>
          <DetailSection title="Entry">
            <p className="mb-2 rounded border border-border bg-muted/40 p-2 text-[11.5px] leading-relaxed text-foreground">{log.message}</p>
            <dl>
              <DetailRow label="Timestamp" mono>
                {formatDateTime(log.timestamp)}
              </DetailRow>
              <DetailRow label="Received" mono>
                {formatDateTime(log.receivedAt)}
              </DetailRow>
              <DetailRow label="Source">{LOG_SOURCE_LABEL[log.source] ?? log.source}</DetailRow>
              <DetailRow label="Category">{log.category}</DetailRow>
              <DetailRow label="Component" mono>
                {log.component}
              </DetailRow>
              <DetailRow label="Event type" mono>
                {log.eventType}
              </DetailRow>
              <DetailRow label="Clinic" mono>
                {log.customerId ?? "—"}
              </DetailRow>
              <DetailRow label="Instance" mono>
                {log.instanceId ?? "—"}
              </DetailRow>
              <DetailRow label="Device" mono>
                {log.deviceId ?? "—"}
              </DetailRow>
              <DetailRow label="Correlation" mono>
                {log.correlationId ?? "—"}
              </DetailRow>
              <DetailRow label="Request" mono>
                {log.requestId ?? "—"}
              </DetailRow>
              <DetailRow label="Sync run" mono>
                {log.syncRunId ?? "—"}
              </DetailRow>
              <DetailRow label="Error code" mono>
                {log.errorCode ?? "—"}
              </DetailRow>
            </dl>
          </DetailSection>

          <DetailSection title="Structured metadata">
            {log.metadata ? (
              <pre className="overflow-x-auto rounded border border-border bg-muted/40 p-2 font-mono text-[10.5px] leading-relaxed text-muted-foreground">
                {JSON.stringify(log.metadata, null, 2)}
              </pre>
            ) : (
              <p className="text-[11.5px] text-muted-foreground">No structured metadata on this entry.</p>
            )}
            <p className="mt-2 text-[10.5px] leading-relaxed text-muted-foreground">
              Metadata is an allowlist of operational fields. Payloads, headers, credentials and patient data are never collected.
            </p>
          </DetailSection>

          <DetailSection title="Related log entries">
            {detail.related.logs.length === 0 ? (
              <p className="text-[11.5px] text-muted-foreground">No other entries share this identifier.</p>
            ) : (
              <ul className="space-y-1">
                {detail.related.logs.slice(0, 6).map((entry) => (
                  <li key={entry.id} className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="truncate text-foreground">{entry.message}</span>
                    <span className="whitespace-nowrap font-mono text-[10px] text-muted-foreground">{formatClock(entry.timestamp)}</span>
                  </li>
                ))}
              </ul>
            )}
          </DetailSection>

          <DetailSection title="Related events">
            {detail.related.events.length === 0 ? (
              <p className="text-[11.5px] text-muted-foreground">No correlated events.</p>
            ) : (
              <ul className="space-y-1">
                {detail.related.events.slice(0, 6).map((event) => (
                  <li key={event.id} className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="truncate text-foreground">{event.message}</span>
                    <span className="whitespace-nowrap font-mono text-[10px] text-muted-foreground">{formatClock(event.timestamp)}</span>
                  </li>
                ))}
              </ul>
            )}
          </DetailSection>

          <InvestigationLinks
            links={[
              log.customerId ? { label: "Clinic dashboard", to: "/clinics/$customerId", params: { customerId: log.customerId } } : null,
              log.deviceId ? { label: "Devices", to: "/devices" } : null,
              { label: "Live events", to: "/monitoring/live-events" },
            ].filter(Boolean)}
          />
        </>
      ) : null}
    </DetailPanel>
  );
}