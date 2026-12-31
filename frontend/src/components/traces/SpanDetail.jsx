import { DetailRow, DetailSection } from "@/components/monitoring/DetailPanel";
import { SPAN_ATTRIBUTE_ALLOWLIST, SPAN_COMPONENT_LABEL, SPAN_STATUS } from "@/lib/monitoring/contracts";
import { formatDuration, formatNumber } from "@/lib/format";

const LABEL_BY_KEY = Object.fromEntries(SPAN_ATTRIBUTE_ALLOWLIST.map((entry) => [entry.key, entry.label]));

export function SpanDetail({ span, trace }) {
  if (!span) return null;
  const attributes = Object.entries(span.attributes ?? {}).filter(([key]) => LABEL_BY_KEY[key]);

  return (
    <div className="rounded border border-border bg-card p-3">
      <div className="mb-2 flex items-center justify-between gap-2">
        <p className="truncate text-[12px] font-medium text-foreground">{span.operation}</p>
        <span className={span.status === SPAN_STATUS.ERROR ? "text-[11px] font-medium text-danger" : "text-[11px] font-medium text-success"}>
          {span.status === SPAN_STATUS.ERROR ? "Failed" : "OK"}
        </span>
      </div>

      <DetailRow label="Span ID" mono>
        {span.spanId}
      </DetailRow>
      <DetailRow label="Parent span" mono>
        {span.parentSpanId ?? "root"}
      </DetailRow>
      <DetailRow label="Component">{SPAN_COMPONENT_LABEL[span.component] ?? span.component}</DetailRow>
      <DetailRow label="Start offset" mono>
        {formatDuration(span.startOffsetMs)}
      </DetailRow>
      <DetailRow label="Duration" mono>
        {formatDuration(span.durationMs)}
      </DetailRow>
      <DetailRow label="Self time" mono>
        {formatDuration(span.selfMs ?? span.durationMs)}
      </DetailRow>
      <DetailRow label="Error code" mono>
        {span.errorCode ?? "—"}
      </DetailRow>
      <DetailRow label="Trace" mono>
        {trace.traceId}
      </DetailRow>

      <DetailSection title="Allowlisted attributes" className="mt-3">
        {attributes.length === 0 ? (
          <p className="text-[11px] text-muted-foreground">No attributes recorded on this span.</p>
        ) : (
          <div className="space-y-0.5">
            {attributes.map(([key, value]) => (
              <DetailRow key={key} label={LABEL_BY_KEY[key]} mono>
                {String(value)}
              </DetailRow>
            ))}
          </div>
        )}
        <p className="mt-2 text-[10.5px] leading-relaxed text-muted-foreground">
          Only allowlisted keys are attached to a span. Request bodies, headers, credentials and record content are never collected.
        </p>
      </DetailSection>

      <p className="mt-2 text-[10.5px] text-muted-foreground">
        {formatNumber(trace.spans.length)} spans in this trace · total {formatDuration(trace.durationMs)}
      </p>
    </div>
  );
}