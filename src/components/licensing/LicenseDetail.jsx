import { DetailPanel, DetailRow, DetailSection } from "@/components/monitoring/DetailPanel";
import { InvestigationLinks } from "@/components/investigation/InvestigationLinks";
import { StatusBadge } from "@/components/monitoring/StatusBadge";
import { LICENSE_ELIGIBILITY_LABEL } from "@/lib/monitoring/contracts";
import { failureReasonLabel } from "@/lib/monitoring/views/licensing";
import { formatDateTime } from "@/lib/format";

/** One clinic's licensing record. Expiration data is not assumed to exist. */
export function LicenseDetail({ detail, onClose }) {
  const latest = detail?.latest;

  return (
    <DetailPanel
      open={Boolean(detail)}
      onOpenChange={(open) => !open && onClose()}
      title={detail ? detail.customer.name : "Licensing"}
      description={detail ? detail.customer.code : undefined}
      badge={
        detail ? (
          <StatusBadge state={detail.eligibility === "ineligible" ? "unhealthy" : detail.eligibility === "unknown" ? "unknown" : "healthy"} />
        ) : null
      }
    >
      {detail ? (
        <>
          <DetailSection title="License">
            <dl>
              <DetailRow label="Customer" mono>
                {detail.customer.id}
              </DetailRow>
              <DetailRow label="Service instance" mono>
                {detail.service?.id ?? "—"}
              </DetailRow>
              <DetailRow label="Product" mono>
                {detail.productId}
              </DetailRow>
              <DetailRow label="Eligibility">{LICENSE_ELIGIBILITY_LABEL[detail.eligibility] ?? detail.eligibility}</DetailRow>
              <DetailRow label="Latest result">{latest ? (latest.eligibility === "eligible" ? "Valid" : "Ineligible") : "No evaluation"}</DetailRow>
              <DetailRow label="Failure reason">{failureReasonLabel(detail.failureReason) ?? "—"}</DetailRow>
              <DetailRow label="Licensed customer" mono>
                {detail.licensedCustomerId ?? "—"}
              </DetailRow>
              <DetailRow label="Evaluated">{latest ? formatDateTime(latest.evaluatedAt) : "Never"}</DetailRow>
            </dl>
          </DetailSection>

          <DetailSection title="Expiration">
            <p className="text-[11.5px] leading-relaxed text-muted-foreground">{detail.expiration.note}</p>
          </DetailSection>

          <DetailSection title="Validation history">
            {detail.history.length === 0 ? (
              <p className="text-[11.5px] text-muted-foreground">No evaluations in this window.</p>
            ) : (
              <ul className="space-y-1">
                {detail.history.slice(0, 10).map((record) => (
                  <li key={record.id} className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="text-foreground">{LICENSE_ELIGIBILITY_LABEL[record.eligibility]}</span>
                    <span className="flex items-center gap-2">
                      <span className="text-muted-foreground">{failureReasonLabel(record.failureReason) ?? "—"}</span>
                      <span className="tnum whitespace-nowrap font-mono text-[10px] text-muted-foreground">{formatDateTime(record.evaluatedAt)}</span>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </DetailSection>

          <DetailSection title="Related synchronization failures">
            {detail.relatedSyncFailures.length === 0 ? (
              <p className="text-[11.5px] text-muted-foreground">No failed synchronization runs for this clinic.</p>
            ) : (
              <ul className="space-y-1">
                {detail.relatedSyncFailures.slice(0, 6).map((execution) => (
                  <li key={execution.id} className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="truncate font-mono text-[10.5px] text-muted-foreground">{execution.syncRunId}</span>
                    <span className="text-danger">{execution.errorCode ?? "failed"}</span>
                  </li>
                ))}
              </ul>
            )}
          </DetailSection>

          <DetailSection title="Related events">
            {detail.relatedEvents.length === 0 ? (
              <p className="text-[11.5px] text-muted-foreground">No licensing events for this clinic.</p>
            ) : (
              <ul className="space-y-1">
                {detail.relatedEvents.slice(0, 6).map((event) => (
                  <li key={event.id} className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="truncate text-foreground">{event.message}</span>
                    <span className="whitespace-nowrap font-mono text-[10px] text-muted-foreground">{formatDateTime(event.timestamp)}</span>
                  </li>
                ))}
              </ul>
            )}
          </DetailSection>

          <InvestigationLinks
            links={[
              { label: "Clinic dashboard", to: "/clinics/$customerId", params: { customerId: detail.customer.id } },
              { label: "Windows services", to: "/monitoring/windows-services", search: { clinic: detail.customer.id } },
              { label: "Synchronization", to: "/monitoring/synchronization", search: { clinic: detail.customer.id } },
              { label: "System logs", to: "/monitoring/system-logs", search: { clinic: detail.customer.id } },
            ]}
          />
        </>
      ) : null}
    </DetailPanel>
  );
}