import { ChevronDown, ChevronRight } from "lucide-react";
import { CHART_COLORS } from "@/lib/chart-theme";
import { SPAN_COMPONENT_COLOR, SPAN_COMPONENT_LABEL } from "@/lib/monitoring/contracts";
import { formatDuration } from "@/lib/format";
import { cn } from "@/lib/utils";

const COLOR_HEX = Object.fromEntries(Object.entries(SPAN_COMPONENT_COLOR).map(([key, name]) => [key, CHART_COLORS[name] ?? CHART_COLORS.slate]));

/**
 * Waterfall. Bars are positioned by span offset against the trace window, so
 * parallel spans sit side by side instead of stacking. Gaps are drawn as
 * uninstrumented time, never as a span.
 */
export function TraceWaterfall({ rows, durationMs, gaps = [], collapsed, onToggle, selectedSpanId, onSelectSpan }) {
  const total = Math.max(1, durationMs);
  return (
    <div className="rounded border border-border">
      <div className="flex items-center justify-between border-b border-border px-3 py-1.5 text-[10.5px] uppercase tracking-[0.06em] text-muted-foreground">
        <span>Span</span>
        <span className="tnum">{formatDuration(durationMs)}</span>
      </div>

      <div className="divide-y divide-border/50">
        {rows.map((row) => {
          const left = (row.startOffsetMs / total) * 100;
          const width = Math.max(0.8, (row.durationMs / total) * 100);
          const color = COLOR_HEX[row.component] ?? CHART_COLORS.slate;
          const selected = row.spanId === selectedSpanId;
          return (
            <div
              key={row.spanId}
              className={cn("flex items-center gap-2 px-2 py-1 transition-colors hover:bg-accent/60", selected && "bg-accent")}
              style={{ paddingLeft: `${8 + row.depth * 12}px` }}
            >
              <button
                type="button"
                onClick={() => row.hasChildren && onToggle(row.spanId)}
                aria-label={row.hasChildren ? (row.expanded ? "Collapse span children" : "Expand span children") : "No child spans"}
                className={cn("flex h-4 w-4 shrink-0 items-center justify-center rounded text-muted-foreground", !row.hasChildren && "opacity-0")}
                tabIndex={row.hasChildren ? 0 : -1}
              >
                {row.hasChildren ? row.expanded ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" /> : null}
              </button>

              <button type="button" onClick={() => onSelectSpan(row)} className="flex min-w-0 flex-1 items-center gap-2 text-left" title={`${SPAN_COMPONENT_LABEL[row.component]} · ${row.operation}`}>
                <span className="w-[46%] min-w-0 truncate text-[11.5px] text-foreground">
                  {row.operation}
                  {row.orphan ? <span className="ml-1 text-[10px] text-warning">orphan</span> : null}
                </span>
                <span className="relative h-3 flex-1 overflow-hidden rounded-sm bg-muted/60">
                  <span
                    className={cn("absolute top-0 h-full rounded-sm", row.status === "error" && "ring-1 ring-danger")}
                    style={{ left: `${left}%`, width: `${width}%`, backgroundColor: color, opacity: row.status === "error" ? 0.95 : 0.8 }}
                  />
                </span>
                <span className="tnum w-[62px] shrink-0 text-right text-[10.5px] text-muted-foreground">{formatDuration(row.durationMs)}</span>
              </button>
            </div>
          );
        })}
      </div>

      {gaps.length > 0 ? (
        <div className="border-t border-border px-3 py-1.5 text-[10.5px] text-muted-foreground">
          Uninstrumented time:{" "}
          {gaps.map((gap, index) => (
            <span key={`${gap.start}-${index}`} className="mr-1.5 inline-block rounded border border-dashed border-border px-1 py-0.5 tnum">
              {formatDuration(gap.start)} → {formatDuration(gap.end)}
            </span>
          ))}
        </div>
      ) : null}
    </div>
  );
}