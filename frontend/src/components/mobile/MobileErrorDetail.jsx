import { DetailPanel, DetailRow, DetailSection } from "@/components/monitoring/DetailPanel";
import { SeverityBadge } from "@/components/monitoring/SeverityBadge";
import { InvestigationLinks } from "@/components/investigation/InvestigationLinks";
import { MOBILE_ERROR_CATEGORY_LABEL } from "@/lib/monitoring/contracts";
import { formatClock, formatDateTime, formatNumber } from "@/lib/format";

/** One error group: affected devices, versions, samples, stack and related events. */
export function MobileErrorDetail({ detail, onClose }) {
  const group = detail?.group;

  return (
    <DetailPanel
      open={Boolean(detail)}
      onOpenChange={(open) => !open && onClose()}
      title={group ? group.id : "Error group"}
      description={group?.message}
      badge={group ? <SeverityBadge severity={group.severity} /> : null}
    >
      {detail ? (
        <>
          <DetailSection title="Group">
            <dl>
              <DetailRow label="Fingerprint" mono>
                {group.id}
              </DetailRow>
              <DetailRow label="Category">{MOBILE_ERROR_CATEGORY_LABEL[group.category] ?? group.category}</DetailRow>
              <DetailRow label="Occurrences">{formatNumber(group.occurrences)}</DetailRow>
              <DetailRow label="Affected devices">{formatNumber(group.deviceCount)}</DetailRow>
              <DetailRow label="Affected versions">{group.appVersions.join(", ") || "—"}</DetailRow>
              <DetailRow label="Platforms">{group.platforms.join(", ") || "—"}</DetailRow>
              <DetailRow label="First occurrence">{formatDateTime(group.firstAt)}</DetailRow>
              <DetailRow label="Latest occurrence">{formatDateTime(group.lastAt)}</DetailRow>
            </dl>
          </DetailSection>

          {group.stack ? (
            <DetailSection title="Sanitized stack trace">
              <pre className="overflow-x-auto rounded border border-border bg-muted/40 p-2 font-mono text-[10.5px] leading-relaxed text-muted-foreground">{group.stack}</pre>
            </DetailSection>
          ) : null}

          <DetailSection title="Affected devices">
            {detail.devices.length === 0 ? (
              <p className="text-[11.5px] text-muted-foreground">No device details available.</p>
            ) : (
              <ul className="space-y-1">
                {detail.devices.slice(0, 8).map((device) => (
                  <li key={device.id} className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="truncate font-mono text-muted-foreground">{device.id}</span>
                    <span className="whitespace-nowrap text-foreground">
                      {device.model} · {device.appVersion}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </DetailSection>

          <DetailSection title="Recent samples">
            <ul className="space-y-1.5">
              {group.samples.slice(0, 6).map((sample) => (
                <li key={sample.id} className="rounded border border-border px-2 py-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[10.5px] text-muted-foreground">{formatClock(sample.occurredAt)}</span>
                    <span className="text-[10.5px] text-muted-foreground">
                      {sample.platform} · {sample.appVersion}
                    </span>
                  </div>
                  <p className="mt-0.5 truncate font-mono text-[10.5px] text-foreground">{sample.deviceId}</p>
                </li>
              ))}
            </ul>
          </DetailSection>

          {detail.events.length > 0 ? (
            <DetailSection title="Related events">
              <ul className="space-y-1">
                {detail.events.slice(0, 5).map((event) => (
                  <li key={event.id} className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="truncate text-foreground">{event.message}</span>
                    <span className="whitespace-nowrap font-mono text-[10px] text-muted-foreground">{formatClock(event.timestamp)}</span>
                  </li>
                ))}
              </ul>
            </DetailSection>
          ) : null}

          <InvestigationLinks
            links={[
              { label: "Mobile monitoring", to: "/monitoring/mobile-application" },
              { label: "Devices", to: "/devices" },
              { label: "System logs", to: "/monitoring/system-logs", search: { search: group.id } },
            ]}
          />
        </>
      ) : null}
    </DetailPanel>
  );
}