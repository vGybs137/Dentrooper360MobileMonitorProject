import { DetailPanel, DetailRow, DetailSection } from "@/components/monitoring/DetailPanel";
import { SeverityBadge } from "@/components/monitoring/SeverityBadge";
import { formatDateTime, formatDuration } from "@/lib/format";

function signalLabel(key) {
  return key.replace(/([A-Z])/g, " $1").replace(/^./, (char) => char.toUpperCase());
}

/** One incident: the signal snapshot that opened it and its detection/resolution events. */
export function IncidentDetail({ detail, onClose }) {
  const incident = detail?.incident;
  const signals = incident ? Object.entries(incident.signal ?? {}) : [];

  return (
    <DetailPanel
      open={Boolean(detail)}
      onOpenChange={(open) => !open && onClose()}
      title={incident ? incident.title : "Incident"}
      description={incident ? incident.summary : undefined}
      badge={incident ? <SeverityBadge severity={incident.severity} /> : null}
    >
      {incident ? (
        <>
          <DetailSection title="Incident">
            <dl>
              <DetailRow label="Identifier" mono>
                {incident.id}
              </DetailRow>
              <DetailRow label="Component">{incident.componentLabel}</DetailRow>
              <DetailRow label="Status">{incident.statusLabel}</DetailRow>
              <DetailRow label="Detected by">{incident.detectedByLabel}</DetailRow>
              <DetailRow label="Started">{formatDateTime(incident.startedAt)}</DetailRow>
              <DetailRow label="Resolved">{incident.resolvedAt ? formatDateTime(incident.resolvedAt) : "Not resolved"}</DetailRow>
              <DetailRow label="Duration">{formatDuration(incident.durationMs)}</DetailRow>
              <DetailRow label="Customer" mono>
                {incident.customerId ?? "All clinics"}
              </DetailRow>
            </dl>
          </DetailSection>

          <DetailSection title="Signal at detection">
            {signals.length === 0 ? (
              <p className="text-[11.5px] text-muted-foreground">No signal snapshot was recorded.</p>
            ) : (
              <dl>
                {signals.map(([key, value]) => (
                  <DetailRow key={key} label={signalLabel(key)}>
                    {typeof value === "number" ? Math.round(value * 100) / 100 : String(value ?? "—")}
                  </DetailRow>
                ))}
              </dl>
            )}
          </DetailSection>

          <DetailSection title="Timeline">
            {detail.events.length === 0 ? (
              <p className="text-[11.5px] text-muted-foreground">No events are linked to this incident.</p>
            ) : (
              <ul className="space-y-1.5">
                {detail.events.map((event) => (
                  <li key={event.id} className="border-b border-border/60 pb-1.5 last:border-0">
                    <span className="block text-[11.5px] text-foreground">{event.message}</span>
                    <span className="tnum block font-mono text-[10px] text-muted-foreground">{formatDateTime(event.timestamp)}</span>
                  </li>
                ))}
              </ul>
            )}
          </DetailSection>
        </>
      ) : null}
    </DetailPanel>
  );
}