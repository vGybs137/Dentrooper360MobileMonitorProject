import { DetailPanel, DetailRow, DetailSection } from "@/components/monitoring/DetailPanel";
import { SeverityBadge } from "@/components/monitoring/SeverityBadge";
import { StatusBadge } from "@/components/monitoring/StatusBadge";
import { COMPONENT_LABEL } from "@/lib/monitoring/contracts";
import { customerName, serviceName } from "@/lib/monitoring/lookup";
import { formatAge, formatClock, formatDateTime, formatDuration, formatNumber } from "@/lib/format";

function MetaRows({ entries }) {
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

/** Drill-down content for every selectable row on the overview. */
export function OverviewDetail({ detail, clinics, services, now, onClose }) {
  if (!detail) return null;
  const { type, payload } = detail;

  const close = () => onClose();
  const common = { open: true, onOpenChange: (open) => (open ? null : close()) };

  if (type === "event") {
    return (
      <DetailPanel
        {...common}
        title="Monitoring event"
        description={payload.message}
        badge={<SeverityBadge severity={payload.severity} />}
      >
        <DetailSection title="Event">
          <MetaRows
            entries={[
              ["Event ID", payload.id, true],
              ["Schema version", payload.schemaVersion ?? "1.0", true],
              ["Timestamp", `${formatDateTime(payload.timestamp)} UTC`, true],
              ["Received", `${formatClock(payload.receivedAt ?? payload.timestamp)} UTC`, true],
              ["Severity", payload.severity],
              ["Event type", payload.eventType ?? "—", true],
              ["Component", COMPONENT_LABEL[payload.component] ?? payload.component],
              ["Source", payload.source ?? "—", true],
              ["Instance", payload.instanceId ?? "—", true],
              ["Clinic", customerName(clinics, payload.customerId)],
              ["Correlation ID", payload.correlationId ?? "—", true],
              ["Duration", payload.durationMs ? formatDuration(payload.durationMs) : "—"],
              ["Error code", payload.errorCode ?? "—", true],
            ]}
          />
        </DetailSection>
        {payload.metadata ? (
          <DetailSection title="Structured metadata">
            <MetaRows entries={Object.entries(payload.metadata).map(([key, value]) => [key, String(value ?? "—"), true])} />
          </DetailSection>
        ) : null}
      </DetailPanel>
    );
  }

  if (type === "auth") {
    return (
      <DetailPanel {...common} title="Authentication event" description={payload.derived?.label ?? payload.eventType}>
        <DetailSection title="Audit record">
          <MetaRows
            entries={[
              ["Event ID", payload.id, true],
              ["Event type", payload.eventType, true],
              ["Occurred", `${formatDateTime(payload.occurredAt)} UTC`, true],
              ["Clinic", customerName(clinics, payload.customerId)],
              ["Account", payload.accountId ?? "—", true],
              ["Provider", payload.providerId ?? "—", true],
              ["Device", payload.deviceId ?? "—", true],
              ["Session", payload.sessionId ?? "—", true],
              ["Succeeded", payload.succeeded ? "true" : "false"],
              ["Failure reason", payload.failureReason ?? "—", true],
              ["Severity", payload.derived?.severity ?? "—"],
              ["Risk", payload.derived?.risk ?? "—"],
            ]}
          />
        </DetailSection>
        <p className="text-[10.5px] leading-relaxed text-muted-foreground">
          Open the Authentication &amp; Security module for the full record, metadata and related events. Credentials, tokens and personal identifiers
          are never stored in monitoring records.
        </p>
      </DetailPanel>
    );
  }

  if (type === "sync") {
    return (
      <DetailPanel {...common} title="Synchronization execution" description={`${payload.direction} · ${payload.status}`}>
        <DetailSection title="Execution">
          <MetaRows
            entries={[
              ["Execution ID", payload.id, true],
              ["Clinic", customerName(clinics, payload.customerId)],
              ["Service instance", serviceName(services, payload.serviceInstanceId), true],
              ["Direction", payload.direction],
              ["Status", payload.status],
              ["Records", formatNumber(payload.recordCount)],
              ["Duration", formatDuration(payload.durationMs)],
              ["Started", `${formatClock(payload.startedAt)} UTC`, true],
              ["Finished", `${formatClock(payload.finishedAt)} UTC`, true],
              ["Error code", payload.errorCode ?? "—", true],
            ]}
          />
        </DetailSection>
      </DetailPanel>
    );
  }

  if (type === "service") {
    return (
      <DetailPanel
        {...common}
        title={payload.hostname}
        description={`${payload.name} · v${payload.version}`}
        badge={<StatusBadge state={payload.state} />}
      >
        <DetailSection title="Instance">
          <MetaRows
            entries={[
              ["Instance ID", payload.id, true],
              ["Clinic", customerName(clinics, payload.customerId)],
              ["Hostname", payload.hostname, true],
              ["Version", payload.version, true],
              ["Last heartbeat", payload.lastHeartbeatAt ? formatAge(now - payload.lastHeartbeatAt) : "never"],
              ["Heartbeat lag", payload.heartbeatLagMs ? formatDuration(payload.heartbeatLagMs) : "—"],
              ["Reason", payload.reason ?? "—"],
            ]}
          />
        </DetailSection>
      </DetailPanel>
    );
  }

  if (type === "incident") {
    return (
      <DetailPanel {...common} title={payload.title} description={payload.summary} badge={<SeverityBadge severity={payload.severity} />}>
        <DetailSection title="Incident">
          <MetaRows
            entries={[
              ["Incident ID", payload.id, true],
              ["Status", payload.status],
              ["Severity", payload.severity],
              ["Component", COMPONENT_LABEL[payload.component] ?? payload.component],
              ["Clinic", customerName(clinics, payload.customerId)],
              ["Detected by", payload.detectedBy ?? "threshold"],
              ["Started", `${formatDateTime(payload.startedAt)} UTC`, true],
              ["Age", formatAge(now - payload.startedAt)],
            ]}
          />
        </DetailSection>
        <p className="text-[10.5px] leading-relaxed text-muted-foreground">
          Detection only. Assignment, acknowledgement and resolution workflows are scheduled for a later phase.
        </p>
      </DetailPanel>
    );
  }

  if (type === "clinic") {
    return (
      <DetailPanel {...common} title={payload.name} description={payload.region} badge={<StatusBadge state={payload.health} />}>
        <DetailSection title="Clinic">
          <MetaRows
            entries={[
              ["Customer ID", payload.id, true],
              ["Region", payload.region],
              ["Registered devices", formatNumber(payload.devices)],
              ["Pending sync records", formatNumber(payload.pendingSync ?? 0)],
              ["Last telemetry", payload.lastSeenAt ? formatAge(now - payload.lastSeenAt) : "—"],
            ]}
          />
        </DetailSection>
      </DetailPanel>
    );
  }

  return null;
}