import { Link } from "@tanstack/react-router";
import { DetailPanel, DetailRow, DetailSection } from "@/components/monitoring/DetailPanel";
import { SeverityBadge } from "@/components/monitoring/SeverityBadge";
import { COMPONENT_LABEL } from "@/lib/monitoring/contracts";
import { customerName, serviceName } from "@/lib/monitoring/lookup";
import { formatClock, formatDateTime, formatDuration } from "@/lib/format";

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

const LINK_CLASS = "inline-flex items-center gap-1 text-[11px] font-medium text-primary hover:underline";

/** Full event record, its correlation group and cross-module navigation. */
export function EventDetail({ event, related = [], clinics, services = [], onClose, onSelectRelated }) {
  if (!event) return null;

  const syncRelated = event.eventType?.startsWith("sync.") || event.component === "sync_engine";

  return (
    <DetailPanel
      open
      onOpenChange={(open) => (open ? null : onClose())}
      title="Monitoring event"
      description={event.message}
      badge={<SeverityBadge severity={event.severity} />}
      className="sm:max-w-[500px]"
    >
      <DetailSection title="Event">
        <Rows
          entries={[
            ["Event ID", event.id, true],
            ["Schema version", event.schemaVersion ?? "1.0", true],
            ["Timestamp", `${formatDateTime(event.timestamp)} ${formatClock(event.timestamp)} UTC`, true],
            ["Received", `${formatClock(event.receivedAt ?? event.timestamp)} UTC`, true],
            ["Severity", event.severity],
            ["Event type", event.eventType, true],
            ["Component", COMPONENT_LABEL[event.component] ?? event.component],
            ["Source", event.source ?? "—", true],
            ["Instance", event.instanceId ?? "—", true],
            ["Clinic", customerName(clinics, event.customerId)],
            ["Correlation ID", event.correlationId ?? "—", true],
            ["Duration", event.durationMs ? formatDuration(event.durationMs) : "—"],
            ["Error code", event.errorCode ?? "—", true],
          ]}
        />
      </DetailSection>

      {event.metadata && Object.keys(event.metadata).length > 0 ? (
        <DetailSection title="Structured metadata (allowlisted)">
          <Rows entries={Object.entries(event.metadata).map(([key, value]) => [key, String(value ?? "—"), true])} />
        </DetailSection>
      ) : null}

      <DetailSection title="Navigate">
        <div className="flex flex-col gap-1.5">
          {event.customerId ? (
            <Link to="/clinics/$customerId" params={{ customerId: event.customerId }} className={LINK_CLASS}>
              Clinic dashboard · {customerName(clinics, event.customerId)}
            </Link>
          ) : null}
          {event.instanceId ? (
            <Link to="/monitoring/windows-services" search={{ clinic: event.customerId ?? undefined }} className={LINK_CLASS}>
              Windows services · {serviceName(services, event.instanceId)}
            </Link>
          ) : null}
          {syncRelated ? (
            <Link to="/monitoring/synchronization" search={{ clinic: event.customerId ?? undefined }} className={LINK_CLASS}>
              Synchronization history
            </Link>
          ) : null}
          {event.component === "auth_service" ? (
            <Link to="/monitoring/auth-security" search={{ clinic: event.customerId ?? undefined }} className={LINK_CLASS}>
              Authentication audit
            </Link>
          ) : null}
          {event.component === "outbox_queue" ? (
            <Link to="/monitoring/outbox-queues" search={{ clinic: event.customerId ?? undefined }} className={LINK_CLASS}>
              Outbox queues
            </Link>
          ) : null}
        </div>
      </DetailSection>

      {related.length > 0 ? (
        <DetailSection title={`Correlated events (${related.length})`}>
          <ul className="space-y-1">
            {related.map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => onSelectRelated?.(item)}
                  className="flex w-full items-center justify-between gap-3 rounded border border-border/60 px-2 py-1.5 text-left transition-colors hover:bg-accent/50"
                >
                  <span className="min-w-0">
                    <span className="block truncate text-[11.5px] text-foreground">{item.message}</span>
                    <span className="block truncate font-mono text-[10px] text-muted-foreground">{formatClock(item.timestamp)} · {item.eventType}</span>
                  </span>
                  <SeverityBadge severity={item.severity} className="shrink-0" />
                </button>
              </li>
            ))}
          </ul>
        </DetailSection>
      ) : null}

      <p className="text-[10.5px] leading-relaxed text-muted-foreground">
        Event metadata is a closed allowlist: route templates, status codes, record counts and regions only. Request bodies, payloads and personal data
        are never captured.
      </p>
    </DetailPanel>
  );
}