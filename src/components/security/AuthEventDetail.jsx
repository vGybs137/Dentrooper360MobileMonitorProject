import { DetailPanel, DetailRow, DetailSection } from "@/components/monitoring/DetailPanel";
import { SeverityBadge } from "@/components/monitoring/SeverityBadge";
import { AUTH_CATEGORY_LABEL } from "@/lib/monitoring/contracts";
import { failureReasonLabel } from "@/lib/monitoring/auth-events";
import { formatClock, formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";

function Rows({ entries }) {
  return (
    <dl>
      {entries.map(([label, value, mono]) => (
        <DetailRow key={label} label={label} mono={mono}>
          {value}
        </DetailRow>
      ))}
    </dl>
  );
}

/**
 * Full audit record drill-down.
 *
 * Source columns and monitoring-derived classification are shown in separate
 * sections so the original audit data is never confused with an inference.
 */
export function AuthEventDetail({ record, related = [], clinics = [], onClose, onSelectRelated }) {
  if (!record) return null;

  return (
    <DetailPanel
      open
      onOpenChange={(open) => (open ? null : onClose())}
      title="Authentication audit record"
      description={record.derived.label}
      badge={<SeverityBadge severity={record.displaySeverity ?? record.derived.severity} />}
    >
      <DetailSection title="Source audit record">
        <Rows
          entries={[
            ["Id", record.id, true],
            ["EventType", record.eventType, true],
            ["OccurredAt", `${formatDateTime(record.occurredAt)} ${formatClock(record.occurredAt)} UTC`, true],
            ["ProviderId", record.providerId ?? "—", true],
            ["AccountId", record.accountId ?? "—", true],
            ["CustomerId", record.customerId ?? "—", true],
            ["FromCustomerId", record.fromCustomerId ?? "—", true],
            ["ToCustomerId", record.toCustomerId ?? "—", true],
            ["DeviceId", record.deviceId ?? "—", true],
            ["SessionId", record.sessionId ?? "—", true],
            ["Succeeded", record.succeeded ? "true" : "false", true],
            ["FailureReason", record.failureReason ? `${record.failureReason} (${failureReasonLabel(record.failureReason)})` : "—"],
            ["IpAddress", record.ipAddress ?? "—", true],
          ]}
        />
      </DetailSection>

      <DetailSection title="MetadataJson (allowlisted)">
        {record.metadataJson && Object.keys(record.metadataJson).length > 0 ? (
          <Rows entries={Object.entries(record.metadataJson).map(([key, value]) => [key, String(value ?? "—"), true])} />
        ) : (
          <p className="text-[11px] text-muted-foreground">No metadata recorded.</p>
        )}
      </DetailSection>

      <DetailSection title="Classification (monitoring-derived)">
        <Rows
          entries={[
            ["Severity", record.displaySeverity ?? record.derived.severity],
            ["Base severity", record.derived.severity],
            ["Category", AUTH_CATEGORY_LABEL[record.derived.category] ?? record.derived.category],
            ["Risk", record.derived.risk],
            ["Security relevant", record.derived.securityRelevant ? "yes" : "no"],
          ]}
        />
        {record.elevated ? (
          <p className="mt-2 rounded border border-warning/30 bg-warning/10 px-2 py-1.5 text-[10.5px] leading-relaxed text-warning">
            Severity escalated one step because this clinic shows elevated authentication failures in the selected range.
          </p>
        ) : null}
        <p className="mt-2 text-[10.5px] leading-relaxed text-muted-foreground">
          Severity, category and risk are computed by the monitoring layer from the event registry. They are never written back to the audit table.
        </p>
      </DetailSection>

      {related.length > 0 ? (
        <DetailSection title={`Related events (${related.length})`}>
          <ul className="space-y-1">
            {related.map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => onSelectRelated?.(item)}
                  className="flex w-full items-center justify-between gap-3 rounded border border-border/60 px-2 py-1.5 text-left transition-colors hover:bg-accent/50"
                >
                  <span className="min-w-0">
                    <span className="block truncate text-[11.5px] text-foreground">{item.derived.label}</span>
                    <span className="block truncate font-mono text-[10px] text-muted-foreground">{formatClock(item.occurredAt)} · {item.deviceId ?? item.accountId ?? "—"}</span>
                  </span>
                  <span className={cn("shrink-0 text-[10.5px]", item.succeeded ? "text-success" : "text-danger")}>{item.succeeded ? "ok" : "failed"}</span>
                </button>
              </li>
            ))}
          </ul>
        </DetailSection>
      ) : null}

      <p className="text-[10.5px] leading-relaxed text-muted-foreground">
        Credentials, tokens, passwords and personal identifiers are never stored in monitoring records. IP addresses, account, provider and device
        identifiers are restricted operational data.
      </p>
    </DetailPanel>
  );
}