import { DetailPanel, DetailRow, DetailSection } from "@/components/monitoring/DetailPanel";
import { TimeSeriesChart } from "@/components/monitoring/TimeSeriesChart";
import { DistributionChart } from "@/components/monitoring/DistributionChart";
import { InvestigationLinks } from "@/components/investigation/InvestigationLinks";
import { SeverityBadge } from "@/components/monitoring/SeverityBadge";
import { SERIES_COLORS } from "@/lib/chart-theme";
import { formatClock, formatDateTime, formatNumber, formatPercent } from "@/lib/format";

const HISTORY_SERIES = [
  { key: "requests", label: "Requests", color: SERIES_COLORS.success, type: "bar" },
  { key: "errors", label: "5xx", color: SERIES_COLORS.failed, type: "bar" },
];

/** Endpoint drill-down: historical performance, status mix, recent errors, related events. */
export function ApiEndpointDetail({ detail, onClose }) {
  const endpoint = detail?.endpoint;

  return (
    <DetailPanel
      open={Boolean(detail)}
      onOpenChange={(open) => !open && onClose()}
      title={endpoint ? `${endpoint.method} ${endpoint.route}` : "Endpoint"}
      description={endpoint ? `${endpoint.category} · ${formatNumber(endpoint.requests)} requests in range` : undefined}
      badge={endpoint ? <span className="rounded border border-border bg-muted px-1.5 py-0.5 text-[10px] uppercase text-muted-foreground">{endpoint.method}</span> : null}
    >
      {detail ? (
        <>
          <DetailSection title="Performance">
            <dl>
              <DetailRow label="Success rate">{formatPercent(endpoint.successRate, 2)}</DetailRow>
              <DetailRow label="Client error rate">{formatPercent(endpoint.clientErrorRate, 2)}</DetailRow>
              <DetailRow label="Server error rate">{formatPercent(endpoint.serverErrorRate, 2)}</DetailRow>
              <DetailRow label="Average duration">{formatNumber(endpoint.avgDurationMs)} ms</DetailRow>
              <DetailRow label="P50 / P95 / P99">
                {formatNumber(endpoint.p50)} / {formatNumber(endpoint.p95)} / {formatNumber(endpoint.p99)} ms
              </DetailRow>
              <DetailRow label="Last request">{endpoint.lastRequestAt ? formatDateTime(endpoint.lastRequestAt) : "—"}</DetailRow>
              <DetailRow label="Last error">{endpoint.lastErrorAt ? formatDateTime(endpoint.lastErrorAt) : "None"}</DetailRow>
            </dl>
          </DetailSection>

          <DetailSection title="Sampled history">
            {detail.history.length > 0 ? (
              <TimeSeriesChart data={detail.history} series={HISTORY_SERIES} height={130} bucketMinutes={detail.window?.bucketMinutes ?? 15} showLegend={false} />
            ) : (
              <p className="text-[11.5px] text-muted-foreground">No sampled requests for this endpoint in the window.</p>
            )}
            <p className="mt-1 text-[10.5px] text-muted-foreground">{formatNumber(detail.sampled)} sampled requests retained in the request buffer.</p>
          </DetailSection>

          <DetailSection title="Response status distribution">
            <DistributionChart data={detail.statusMix} variant="bars" height={150} valueLabel="responses" emptyTitle="No sampled responses" />
          </DetailSection>

          <DetailSection title="Recent sanitized errors">
            {detail.errors.length === 0 ? (
              <p className="text-[11.5px] text-muted-foreground">No errors sampled for this endpoint.</p>
            ) : (
              <ul className="space-y-1.5">
                {detail.errors.slice(0, 8).map((request) => (
                  <li key={request.id} className="rounded border border-border bg-muted/30 px-2 py-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[10.5px] text-muted-foreground">{formatClock(request.timestamp)}</span>
                      <span className="tnum text-[11px] font-medium text-danger">{request.status}</span>
                    </div>
                    <div className="mt-0.5 flex items-center justify-between gap-2 text-[10.5px] text-muted-foreground">
                      <span className="font-mono">{request.errorCode ?? "—"}</span>
                      <span className="tnum">{formatNumber(request.durationMs)} ms</span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </DetailSection>

          <DetailSection title="Related events">
            {detail.events.length === 0 ? (
              <p className="text-[11.5px] text-muted-foreground">No correlated events.</p>
            ) : (
              <ul className="space-y-1.5">
                {detail.events.slice(0, 6).map((event) => (
                  <li key={event.id} className="rounded border border-border px-2 py-1.5">
                    <div className="flex items-center gap-1.5">
                      <SeverityBadge severity={event.severity} />
                      <span className="font-mono text-[10.5px] text-muted-foreground">{event.correlationId}</span>
                    </div>
                    <p className="mt-1 text-[11px] text-foreground">{event.message}</p>
                  </li>
                ))}
              </ul>
            )}
          </DetailSection>

          <InvestigationLinks
            links={[
              { label: "Request explorer", to: "/monitoring/backend-api" },
              { label: "System logs", to: "/monitoring/system-logs", search: { search: endpoint.route } },
            ]}
          />
        </>
      ) : null}
    </DetailPanel>
  );
}