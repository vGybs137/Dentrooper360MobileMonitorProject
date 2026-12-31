import { ChartCard } from "@/components/monitoring/ChartCard";
import { StatusBadge } from "@/components/monitoring/StatusBadge";
import { CAUSALITY, CAUSALITY_DESCRIPTION, CAUSALITY_LABEL } from "@/lib/monitoring/contracts";
import { formatDuration, formatNumber, formatPercent } from "@/lib/format";
import { cn } from "@/lib/utils";

const CLASSIFICATION_STYLE = {
  [CAUSALITY.CONFIRMED_FAILURE]: "border-danger/30 bg-danger/10 text-danger",
  [CAUSALITY.CORRELATED_EVENT]: "border-warning/30 bg-warning/10 text-warning",
  [CAUSALITY.CONTRIBUTING_FACTOR]: "border-violet/30 bg-violet/10 text-violet",
  [CAUSALITY.UNKNOWN_CAUSE]: "border-neutral/30 bg-neutral/10 text-neutral",
};

/** Observed communication between components, with metrics per edge. */
export function DependencyView({ data, status }) {
  const grouped = Object.values(CAUSALITY).map((key) => ({ key, label: CAUSALITY_LABEL[key], items: data.evidence.filter((item) => item.classification === key) }));

  return (
    <div className="grid gap-2.5 xl:grid-cols-2">
      <ChartCard
        title="Component communication"
        description="Edges derived from parent/child span relationships. An unobserved edge is shown as unknown, never as zero traffic."
        status={status}
        emptyTitle="No spans in this range"
      >
        <div className="divide-y divide-border/60">
          {data.edges.map((edge) => (
            <div key={edge.id} className="flex flex-wrap items-center justify-between gap-2 py-1.5 text-[11.5px]">
              <span className="min-w-0 truncate text-foreground">
                {edge.fromLabel} <span className="text-muted-foreground">→</span> {edge.toLabel}
                <span className="ml-1.5 text-[10.5px] text-muted-foreground">{edge.protocol}</span>
              </span>
              {edge.observed ? (
                <span className="flex items-center gap-3 text-[11px] text-muted-foreground">
                  <span className="tnum">{formatNumber(edge.requestVolume)} spans</span>
                  <span className="tnum">{formatDuration(edge.latencyP95 ?? 0)} p95</span>
                  <span className={cn("tnum", (edge.errorRate ?? 0) > 1 ? "text-danger" : "text-foreground")}>{formatPercent(edge.errorRate ?? 0, 1)}</span>
                  <StatusBadge state={edge.state} />
                </span>
              ) : (
                <span className="text-[11px] text-muted-foreground">Not observed in this window</span>
              )}
            </div>
          ))}
        </div>
      </ChartCard>

      <ChartCard title="Component health from spans" description="Error rate and P95 latency of each participating component" status={status} emptyTitle="No spans in this range">
        <div className="divide-y divide-border/60">
          {data.nodes
            .filter((node) => node.spanCount > 0)
            .map((node) => (
              <div key={node.component} className="flex items-center justify-between gap-2 py-1.5 text-[11.5px]">
                <span className="text-foreground">{node.label}</span>
                <span className="flex items-center gap-3 text-[11px] text-muted-foreground">
                  <span className="tnum">{formatNumber(node.spanCount)} spans</span>
                  <span className="tnum">{formatDuration(node.latencyP95 ?? 0)} p95</span>
                  <span className={cn("tnum", (node.errorRate ?? 0) > 1 ? "text-danger" : "text-foreground")}>{formatPercent(node.errorRate ?? 0, 1)}</span>
                  <StatusBadge state={node.state} />
                </span>
              </div>
            ))}
        </div>
      </ChartCard>

      <ChartCard
        className="xl:col-span-2"
        title="Failure evidence"
        description="What was observed, separated from what merely happened at the same time. Correlation is never presented as proof of causation."
        status={status}
        emptyTitle="No failures observed"
        footer="No AI-generated conclusion is produced in this phase. A failure with no matching evidence stays an unknown cause."
      >
        <div className="grid gap-2 md:grid-cols-2">
          {grouped.map((group) => (
            <div key={group.key} className="rounded border border-border p-2.5">
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <span className={cn("rounded border px-1.5 py-0.5 text-[10.5px] font-medium", CLASSIFICATION_STYLE[group.key])}>{group.label}</span>
                <span className="tnum text-[11px] text-muted-foreground">{group.items.length}</span>
              </div>
              <p className="mb-1.5 text-[10.5px] leading-relaxed text-muted-foreground">{CAUSALITY_DESCRIPTION[group.key]}</p>
              {group.items.length === 0 ? (
                <p className="text-[11px] text-muted-foreground">None in this window.</p>
              ) : (
                <div className="space-y-1.5">
                  {group.items.slice(0, 4).map((item) => (
                    <div key={item.id} className="text-[11px]">
                      <p className="font-medium text-foreground">
                        {item.label} · {item.summary}
                      </p>
                      {item.evidence.slice(0, 2).map((line) => (
                        <p key={line} className="truncate text-[10.5px] text-muted-foreground">
                          {line}
                        </p>
                      ))}
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      </ChartCard>
    </div>
  );
}