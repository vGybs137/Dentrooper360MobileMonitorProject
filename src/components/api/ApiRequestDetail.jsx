import { DetailPanel, DetailRow, DetailSection } from "@/components/monitoring/DetailPanel";
import { InvestigationLinks } from "@/components/investigation/InvestigationLinks";
import { SeverityBadge } from "@/components/monitoring/SeverityBadge";
import { classifyHttpStatus } from "@/lib/monitoring/api-metrics";
import { HTTP_CLASS, HTTP_CLASS_LABEL } from "@/lib/monitoring/contracts";
import { formatClock, formatDateTime, formatNumber } from "@/lib/format";

/** One request: identifiers, classification and everything it correlates with. */
export function ApiRequestDetail({ detail, onClose }) {
  const request = detail?.request;

  return (
    <DetailPanel
      open={Boolean(detail)}
      onOpenChange={(open) => !open && onClose()}
      title={request ? request.id : "Request"}
      description={request ? `${request.method} ${request.route}` : undefined}
      badge={request ? <span className="rounded border border-border bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">{request.status}</span> : null}
    >
      {detail ? (
        <>
          <DetailSection title="Request">
            <dl>
              <DetailRow label="Timestamp" mono>
                {formatDateTime(request.timestamp)}
              </DetailRow>
              <DetailRow label="Endpoint" mono>
                {request.method} {request.route}
              </DetailRow>
              <DetailRow label="Status">
                {request.status} · {HTTP_CLASS_LABEL[classifyHttpStatus(request.status)] ?? request.outcome}
              </DetailRow>
              <DetailRow label="Duration">{formatNumber(request.durationMs)} ms</DetailRow>
              <DetailRow label="Source">{request.source.replace(/_/g, " ")}</DetailRow>
              <DetailRow label="Clinic" mono>
                {request.customerId ?? "—"}
              </DetailRow>
              <DetailRow label="Backend instance" mono>
                {request.instanceId}
              </DetailRow>
              <DetailRow label="Request / response size">
                {formatNumber(request.requestBytes)} B / {formatNumber(request.responseBytes)} B
              </DetailRow>
              <DetailRow label="Error code" mono>
                {request.errorCode ?? "—"}
              </DetailRow>
              <DetailRow label="Correlation" mono>
                {request.correlationId}
              </DetailRow>
            </dl>
            <p className="mt-2 text-[10.5px] leading-relaxed text-muted-foreground">
              Bodies, headers, query strings and credentials are never captured. Only identifiers, the normalized route and allowlisted metadata are retained.
            </p>
          </DetailSection>

          {detail.syncRun ? (
            <DetailSection title="Synchronization run">
              <dl>
                <DetailRow label="Run" mono>
                  {detail.syncRun.syncRunId}
                </DetailRow>
                <DetailRow label="Direction">{detail.syncRun.direction}</DetailRow>
                <DetailRow label="Status">{detail.syncRun.status}</DetailRow>
                <DetailRow label="Started">{formatClock(detail.syncRun.startedAt)}</DetailRow>
              </dl>
            </DetailSection>
          ) : null}

          <DetailSection title="Correlated events">
            {detail.events.length === 0 ? (
              <p className="text-[11.5px] text-muted-foreground">No events share this correlation identifier.</p>
            ) : (
              <ul className="space-y-1.5">
                {detail.events.slice(0, 8).map((event) => (
                  <li key={event.id} className="rounded border border-border px-2 py-1.5">
                    <div className="flex items-center gap-1.5">
                      <SeverityBadge severity={event.severity} />
                      <span className="text-[10.5px] text-muted-foreground">{formatClock(event.timestamp)}</span>
                    </div>
                    <p className="mt-1 text-[11px] text-foreground">{event.message}</p>
                  </li>
                ))}
              </ul>
            )}
          </DetailSection>

          {detail.dbSamples.length > 0 ? (
            <DetailSection title="Related database failures">
              <ul className="space-y-1">
                {detail.dbSamples.slice(0, 5).map((sample) => (
                  <li key={sample.id} className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="font-mono text-muted-foreground">{sample.operation}</span>
                    <span className="text-danger">{sample.errorCode}</span>
                  </li>
                ))}
              </ul>
            </DetailSection>
          ) : null}

          <InvestigationLinks links={detail.links} />
        </>
      ) : null}
    </DetailPanel>
  );
}

export const REQUEST_OUTCOME = HTTP_CLASS;