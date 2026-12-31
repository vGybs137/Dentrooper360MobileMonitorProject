import { ChartCard } from "@/components/monitoring/ChartCard";
import { StatusBadge } from "@/components/monitoring/StatusBadge";
import { TELEMETRY_SOURCE_STATE, TELEMETRY_SOURCE_STATE_LABEL } from "@/lib/monitoring/contracts";
import { formatAge, formatNumber, formatPercent } from "@/lib/format";
import { cn } from "@/lib/utils";

const STATE_TO_HEALTH = {
  [TELEMETRY_SOURCE_STATE.HEALTHY]: "healthy",
  [TELEMETRY_SOURCE_STATE.DEGRADED]: "degraded",
  [TELEMETRY_SOURCE_STATE.STALLED]: "unhealthy",
  [TELEMETRY_SOURCE_STATE.SILENT]: "unknown",
};

export function SourceHealthTable({ data, status }) {
  return (
    <ChartCard
      title="Source health"
      description="Per-source acceptance, latency, sampling and coverage"
      status={status}
      emptyTitle="No sources registered"
      footer="A silent source is a reporting gap, not proof that the component stopped. The pipeline state above distinguishes the two."
    >
      <div className="overflow-x-auto">
        <table className="w-full text-[11.5px]">
          <thead>
            <tr className="border-b border-border text-[10.5px] uppercase tracking-[0.06em] text-muted-foreground">
              <th className="py-1.5 pr-3 text-left font-medium">Source</th>
              <th className="px-2 py-1.5 text-right font-medium">Events / s</th>
              <th className="px-2 py-1.5 text-right font-medium">Accepted</th>
              <th className="px-2 py-1.5 text-right font-medium">Rejected</th>
              <th className="px-2 py-1.5 text-right font-medium">Dropped</th>
              <th className="px-2 py-1.5 text-right font-medium">Duplicate</th>
              <th className="px-2 py-1.5 text-right font-medium">Latency</th>
              <th className="px-2 py-1.5 text-right font-medium">Delay</th>
              <th className="px-2 py-1.5 text-right font-medium">Sampling</th>
              <th className="px-2 py-1.5 text-right font-medium">Coverage</th>
              <th className="px-2 py-1.5 text-right font-medium">Last event</th>
              <th className="py-1.5 pl-2 text-right font-medium">State</th>
            </tr>
          </thead>
          <tbody>
            {data.sources.map((source) => (
              <tr key={source.key} className="border-b border-border/60 last:border-0">
                <td className="py-1.5 pr-3">
                  <p className="text-foreground">{source.label}</p>
                  {source.schemaIssues > 0 ? <p className="text-[10px] text-warning">{source.schemaIssues} unsupported schema versions</p> : null}
                </td>
                <td className="tnum px-2 py-1.5 text-right text-foreground">{formatNumber(source.eventsPerSecond)}</td>
                <td className="tnum px-2 py-1.5 text-right text-muted-foreground">{formatNumber(source.accepted)}</td>
                <td className="tnum px-2 py-1.5 text-right text-muted-foreground">{formatNumber(source.rejected)}</td>
                <td className="tnum px-2 py-1.5 text-right text-muted-foreground">{formatNumber(source.dropped)}</td>
                <td className={cn("tnum px-2 py-1.5 text-right", source.duplicate > source.accepted * 0.02 ? "text-warning" : "text-muted-foreground")}>{formatNumber(source.duplicate)}</td>
                <td className="tnum px-2 py-1.5 text-right text-muted-foreground">{formatNumber(Math.round(source.latencyMs))} ms</td>
                <td className="tnum px-2 py-1.5 text-right text-muted-foreground">{formatNumber(Math.round(source.deliveryDelayMs / 1_000))} s</td>
                <td className="tnum px-2 py-1.5 text-right text-muted-foreground">{formatPercent(source.samplingRate * 100, 0)}</td>
                <td className="tnum px-2 py-1.5 text-right text-muted-foreground">{formatPercent(source.coveragePct, 0)}</td>
                <td className="tnum px-2 py-1.5 text-right text-muted-foreground">{source.ageMs === null ? "Never" : `${formatAge(source.ageMs)} ago`}</td>
                <td className="py-1.5 pl-2 text-right">
                  <StatusBadge state={STATE_TO_HEALTH[source.state] ?? "unknown"} label={TELEMETRY_SOURCE_STATE_LABEL[source.state] ?? source.state} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </ChartCard>
  );
}