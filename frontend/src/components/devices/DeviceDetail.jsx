import { DetailPanel, DetailRow, DetailSection } from "@/components/monitoring/DetailPanel";
import { StatusBadge } from "@/components/monitoring/StatusBadge";
import { SeverityBadge } from "@/components/monitoring/SeverityBadge";
import { InvestigationLinks } from "@/components/investigation/InvestigationLinks";
import { MIGRATION_STATUS_LABEL } from "@/lib/monitoring/contracts";
import { formatAge, formatDateTime, formatNumber } from "@/lib/format";

/** Device drill-down. Read-only: no unlocking, unpairing or session revocation. */
export function DeviceDetail({ detail, onClose }) {
  const device = detail?.device;

  return (
    <DetailPanel
      open={Boolean(detail)}
      onOpenChange={(open) => !open && onClose()}
      title={device ? device.name : "Device"}
      description={device ? device.id : undefined}
      badge={detail ? <StatusBadge state={detail.health.state} /> : null}
    >
      {detail ? (
        <>
          <DetailSection title="Overview">
            <dl>
              <DetailRow label="Platform">{device.platform === "ios" ? "iOS" : "Android"}</DetailRow>
              <DetailRow label="Model">{device.model}</DetailRow>
              <DetailRow label="Application">{device.appVersion}</DetailRow>
              <DetailRow label="Operating system">{device.osVersion}</DetailRow>
              <DetailRow label="Paired">{formatDateTime(device.pairedAt)}</DetailRow>
              <DetailRow label="Last activity">{device.lastSeenAt ? formatAge(detail.device.lastSeenAt ? Date.now() - device.lastSeenAt : null) : "—"}</DetailRow>
              <DetailRow label="Last telemetry">{device.lastTelemetryAt ? formatDateTime(device.lastTelemetryAt) : "Never"}</DetailRow>
              <DetailRow label="Last synchronization">{detail.lastSyncAt ? formatDateTime(detail.lastSyncAt) : "Never"}</DetailRow>
              <DetailRow label="Pairing records">{device.clinicIds?.length ?? 1}</DetailRow>
            </dl>
            {detail.health.reasons.length > 0 ? (
              <ul className="mt-2 space-y-1">
                {detail.health.reasons.map((reason) => (
                  <li key={reason} className="text-[11px] text-muted-foreground">
                    · {reason}
                  </li>
                ))}
              </ul>
            ) : null}
          </DetailSection>

          <DetailSection title="Clinic associations">
            <ul className="space-y-1.5">
              {detail.clinics.map((clinic) => (
                <li key={clinic.id} className="rounded border border-border px-2 py-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11.5px] text-foreground">{clinic.name}</span>
                    <span className="rounded border border-border bg-muted/60 px-1 py-0.5 text-[10px] text-muted-foreground">{clinic.primary ? "Primary" : "Additional"}</span>
                  </div>
                  <div className="mt-0.5 text-[10.5px] text-muted-foreground">
                    {clinic.code} · {clinic.region} · {clinic.serviceHostname ?? "no service"}
                  </div>
                </li>
              ))}
            </ul>
          </DetailSection>

          <DetailSection title="Sessions">
            <dl>
              <DetailRow label="Valid sessions">{detail.sessions.count}</DetailRow>
              <DetailRow label="Locked">{detail.sessions.locked ? "Yes" : "No"}</DetailRow>
              <DetailRow label="Locked until">{detail.sessions.lockedUntil ? formatDateTime(detail.sessions.lockedUntil) : "—"}</DetailRow>
              <DetailRow label="Session identifier" mono>
                {detail.sessions.sessionId ?? "—"}
              </DetailRow>
            </dl>
            <p className="mt-2 text-[10.5px] leading-relaxed text-muted-foreground">Monitoring is read-only. Devices cannot be unlocked, unpaired or have sessions revoked from this console.</p>
          </DetailSection>

          <DetailSection title="Local database">
            <dl>
              <DetailRow label="Initialized">{detail.localDb?.initialized ? "Yes" : "No"}</DetailRow>
              <DetailRow label="Size">{formatNumber(detail.localDb?.sizeMb ?? 0)} MB</DetailRow>
              <DetailRow label="Schema" mono>
                {detail.localDb?.schemaVersion ?? "—"}
              </DetailRow>
              <DetailRow label="Migration">{MIGRATION_STATUS_LABEL[detail.localDb?.migrationStatus] ?? "—"}</DetailRow>
              <DetailRow label="Query P50">{formatNumber(detail.localDb?.queryP50Ms ?? 0)} ms</DetailRow>
              <DetailRow label="Failed operations">{formatNumber(detail.localDb?.failures ?? 0)}</DetailRow>
              <DetailRow label="Pending changes">{formatNumber(detail.localDb?.pendingChanges ?? 0)}</DetailRow>
            </dl>
          </DetailSection>

          <DetailSection title="Network">
            <dl>
              <DetailRow label="Connection">{detail.device.network?.type ?? "—"}</DetailRow>
              <DetailRow label="Online">{detail.device.network?.online ? "Yes" : "Offline (supported)"}</DetailRow>
              <DetailRow label="Changes (24h)">{formatNumber(detail.device.network?.changes24h ?? 0)}</DetailRow>
              <DetailRow label="Samples in range">{formatNumber(detail.network.length)}</DetailRow>
            </dl>
          </DetailSection>

          <DetailSection title="Pairing history">
            <ul className="space-y-1">
              {detail.pairingHistory.map((entry) => (
                <li key={`${entry.clinicId}-${entry.pairedAt}`} className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="truncate text-foreground">{entry.clinicName}</span>
                  <span className="whitespace-nowrap text-muted-foreground">{formatDateTime(entry.pairedAt)}</span>
                </li>
              ))}
            </ul>
          </DetailSection>

          <DetailSection title="Authentication activity">
            {detail.authRecords.length === 0 ? (
              <p className="text-[11.5px] text-muted-foreground">No audit records for this device.</p>
            ) : (
              <ul className="space-y-1">
                {detail.authRecords.slice(0, 8).map((record) => (
                  <li key={record.id} className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="truncate text-foreground">{record.eventType}</span>
                    <span className={record.succeeded ? "text-success" : "text-danger"}>{record.succeeded ? "Succeeded" : record.failureReason}</span>
                  </li>
                ))}
              </ul>
            )}
          </DetailSection>

          <DetailSection title="Runtime errors">
            {detail.errors.length === 0 ? (
              <p className="text-[11.5px] text-muted-foreground">No runtime errors reported by this device.</p>
            ) : (
              <ul className="space-y-1.5">
                {detail.errors.slice(0, 6).map((error) => (
                  <li key={error.id} className="rounded border border-border px-2 py-1.5">
                    <div className="flex items-center gap-1.5">
                      <SeverityBadge severity={error.severity} />
                      <span className="font-mono text-[10px] text-muted-foreground">{error.appVersion}</span>
                    </div>
                    <p className="mt-1 text-[11px] text-foreground">{error.message}</p>
                  </li>
                ))}
              </ul>
            )}
          </DetailSection>

          <DetailSection title="Recent events">
            {detail.events.length === 0 ? (
              <p className="text-[11.5px] text-muted-foreground">No recent system events for this device's clinics.</p>
            ) : (
              <ul className="space-y-1">
                {detail.events.slice(0, 6).map((event) => (
                  <li key={event.id} className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="truncate text-foreground">{event.message}</span>
                    <span className="whitespace-nowrap font-mono text-[10px] text-muted-foreground">{event.eventType}</span>
                  </li>
                ))}
              </ul>
            )}
          </DetailSection>

          <InvestigationLinks
            links={[
              { label: "Mobile application", to: "/monitoring/mobile-application", search: { clinic: detail.clinics[0]?.id } },
              { label: "Authentication", to: "/monitoring/auth-security", search: { clinic: detail.clinics[0]?.id } },
              { label: "System logs", to: "/monitoring/system-logs", search: { deviceId: device.id } },
            ]}
          />
        </>
      ) : null}
    </DetailPanel>
  );
}