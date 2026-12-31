import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { DetailPanel, DetailRow, DetailSection } from "@/components/monitoring/DetailPanel";
import { StatusBadge } from "@/components/monitoring/StatusBadge";
import { TraceWaterfall } from "@/components/traces/TraceWaterfall";
import { SpanDetail } from "@/components/traces/SpanDetail";
import { SPAN_COMPONENT_LABEL, TRACE_KIND_LABEL, TRACE_STATUS, TRACE_STATUS_LABEL } from "@/lib/monitoring/contracts";
import { flattenTree, selfTime } from "@/lib/monitoring/trace-model";
import { formatClock, formatDuration, formatNumber, formatPercent } from "@/lib/format";

const STATE_BY_TRACE = { [TRACE_STATUS.OK]: "healthy", [TRACE_STATUS.ERROR]: "unhealthy", [TRACE_STATUS.INCOMPLETE]: "degraded" };

export function TraceDetail({ detail, open, onOpenChange }) {
  const [collapsed, setCollapsed] = useState(() => new Set());
  const [selectedSpanId, setSelectedSpanId] = useState(null);

  const rows = useMemo(() => {
    if (!detail?.roots) return detail?.rows ?? [];
    return flattenTree(detail.roots, collapsed).map((row) => ({ ...row, selfMs: Math.round(selfTime(row)) }));
  }, [detail, collapsed]);
  const selectedSpan = useMemo(() => (detail ? detail.rows.find((row) => row.spanId === selectedSpanId) ?? null : null), [detail, selectedSpanId]);
  if (!detail) return null;

  const { trace, geometry, related } = detail;
  const toggle = (spanId) =>
    setCollapsed((current) => {
      const next = new Set(current);
      if (next.has(spanId)) next.delete(spanId);
      else next.add(spanId);
      return next;
    });

  return (
    <DetailPanel
      open={open}
      onOpenChange={onOpenChange}
      title={trace.operation}
      description={`${trace.traceId} · started ${formatClock(trace.startedAt)} UTC`}
      badge={<StatusBadge state={STATE_BY_TRACE[trace.status] ?? "unknown"} label={TRACE_STATUS_LABEL[trace.status]} />}
      className="sm:max-w-[620px]"
      footer={
        <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
          <Link to="/monitoring/system-logs" search={{ correlationId: trace.correlationId }} className="text-primary hover:underline">
            Logs for this correlation
          </Link>
          {trace.workflowId ? <span className="font-mono text-[10.5px]">workflow {trace.workflowId}</span> : null}
        </div>
      }
    >
      <DetailSection title="Trace">
        <DetailRow label="Trace ID" mono>
          {trace.traceId}
        </DetailRow>
        <DetailRow label="Operation">{trace.operation}</DetailRow>
        <DetailRow label="Kind">{TRACE_KIND_LABEL[trace.kind] ?? trace.kind}</DetailRow>
        <DetailRow label="Origin">{SPAN_COMPONENT_LABEL[trace.originComponent] ?? trace.originComponent}</DetailRow>
        <DetailRow label="Clinic">
          {related.customer ? (
            <Link to="/clinics/$customerId" params={{ customerId: related.customer.id }} className="text-primary hover:underline">
              {related.customer.name}
            </Link>
          ) : (
            "—"
          )}
        </DetailRow>
        <DetailRow label="Device">
          {related.device ? (
            <Link to="/devices/$deviceId" params={{ deviceId: related.device.id }} className="text-primary hover:underline">
              {related.device.name ?? related.device.id}
            </Link>
          ) : (
            "—"
          )}
        </DetailRow>
        <DetailRow label="Application version">{trace.appVersion ?? "—"}</DetailRow>
        <DetailRow label="Correlation" mono>
          {trace.correlationId}
        </DetailRow>
        <DetailRow label="Sampling">{trace.sampled ? "Complete" : `Partially captured · ${trace.missingSpans} spans missing`}</DetailRow>
      </DetailSection>

      <DetailSection title="Duration">
        <DetailRow label="Wall-clock duration" mono>
          {formatDuration(trace.durationMs)}
        </DetailRow>
        <DetailRow label="Sum of span durations" mono>
          {formatDuration(geometry.sumOfSpansMs)}
        </DetailRow>
        <DetailRow label="Instrumented time" mono>
          {formatDuration(geometry.instrumentedMs)} · {formatPercent(geometry.coveragePct, 1)}
        </DetailRow>
        <DetailRow label="Peak concurrency" mono>
          {formatNumber(geometry.concurrency)} spans
        </DetailRow>
        <DetailRow label="Parallel execution">{geometry.parallel ? "Yes · sibling spans overlap" : "No"}</DetailRow>
        <DetailRow label="Spans" mono>
          {formatNumber(trace.spanCount)} · {trace.failedSpans} failed
        </DetailRow>
        <p className="mt-2 text-[10.5px] leading-relaxed text-muted-foreground">
          Total duration runs from the earliest span start to the latest span end. Overlapping spans are never summed into it.
        </p>
      </DetailSection>

      <DetailSection title="Waterfall">
        <TraceWaterfall
          rows={rows}
          durationMs={trace.durationMs}
          gaps={geometry.gaps}
          onToggle={toggle}
          selectedSpanId={selectedSpanId}
          onSelectSpan={(row) => setSelectedSpanId(row.spanId)}
        />
        <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[10.5px] text-muted-foreground">
          {trace.components.map((component) => (
            <span key={component}>{SPAN_COMPONENT_LABEL[component] ?? component}</span>
          ))}
        </div>
      </DetailSection>

      {selectedSpan ? (
        <DetailSection title="Selected span">
          <SpanDetail span={selectedSpan} trace={trace} />
        </DetailSection>
      ) : null}

      <DetailSection title="Related records">
        <DetailRow label="Failed span codes">{trace.errorCodes.length > 0 ? trace.errorCodes.join(", ") : "None"}</DetailRow>
        <DetailRow label="Log entries">
          {related.logs.length > 0 ? (
            <Link to="/monitoring/system-logs" search={{ correlationId: trace.correlationId }} className="text-primary hover:underline">
              {related.logs.length} entries
            </Link>
          ) : (
            "None"
          )}
        </DetailRow>
        <DetailRow label="API requests">{related.requests.length}</DetailRow>
        <DetailRow label="Events">
          {related.events.length > 0 ? (
            <Link to="/monitoring/live-events" search={{ clinic: trace.customerId ?? undefined }} className="text-primary hover:underline">
              {related.events.length} events
            </Link>
          ) : (
            "None"
          )}
        </DetailRow>
        <DetailRow label="Crash reports">
          {related.crashes.length > 0 ? (
            <Link to="/monitoring/crashes" search={{ group: related.crashes[0].fingerprint }} className="text-primary hover:underline">
              {related.crashes.length} reports
            </Link>
          ) : (
            "None"
          )}
        </DetailRow>
        <DetailRow label="Release">
          {related.release ? (
            <Link to="/monitoring/releases" search={{ release: related.release.id }} className="text-primary hover:underline">
              {related.release.component} {related.release.version}
            </Link>
          ) : (
            "—"
          )}
        </DetailRow>
        <DetailRow label="Workflow">{related.workflow ? `${related.workflow.name} · ${related.workflow.status}` : "Not part of a workflow"}</DetailRow>
      </DetailSection>
    </DetailPanel>
  );
}