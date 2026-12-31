import { ChartCard } from "@/components/monitoring/ChartCard";
import { DistributionChart } from "@/components/monitoring/DistributionChart";
import { CONTENTION_TYPE_LABEL, DB_ENGINE_LABEL } from "@/lib/monitoring/contracts";
import { formatAge, formatDuration, formatNumber } from "@/lib/format";

export function ContentionCard({ data, status, className }) {
  return (
    <ChartCard
      className={className}
      title="Database contention"
      description="Blocking, lock waits, deadlocks, long transactions, pool exhaustion and timeouts"
      status={status}
      emptyTitle="No contention observed"
      footer="Contention is read-only evidence. No blocking session is killed and no query is terminated from this console."
    >
      <div className="grid gap-3 lg:grid-cols-[minmax(0,180px)_minmax(0,1fr)]">
        <DistributionChart data={data.charts.contentionMix} height={150} valueLabel="events" showLegend={false} />
        <div className="max-h-[190px] overflow-y-auto">
          {data.contention.length === 0 ? (
            <p className="text-[11px] text-muted-foreground">No contention events in the window.</p>
          ) : (
            <div className="divide-y divide-border/60">
              {data.contention.slice(0, 12).map((event) => (
                <div key={event.id} className="flex flex-wrap items-center justify-between gap-2 py-1.5 text-[11.5px]">
                  <span className="min-w-0 flex-1 truncate text-foreground">
                    {CONTENTION_TYPE_LABEL[event.type] ?? event.type}
                    <span className="ml-1.5 text-[10.5px] text-muted-foreground">
                      {event.instanceName} · {DB_ENGINE_LABEL[event.engine] ?? event.engine}
                    </span>
                  </span>
                  <span className="tnum text-[11px] text-muted-foreground">
                    wait {formatDuration(event.waitMs)} · {formatDuration(event.durationMs)}
                  </span>
                  <span className="tnum text-[10.5px] text-muted-foreground">{formatAge(Math.max(0, data.generatedAt - event.occurredAt))} ago</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
      <div className="mt-2 grid grid-cols-2 gap-2 border-t border-border pt-2 text-[10.5px] text-muted-foreground md:grid-cols-4">
        <span>
          Events <span className="tnum text-foreground">{formatNumber(data.summary.contention)}</span>
        </span>
        <span>
          Waiting <span className="tnum text-foreground">{formatDuration(data.summary.blockedMs)}</span>
        </span>
        <span>
          Timeouts <span className="tnum text-foreground">{formatNumber(data.summary.timeouts)}</span>
        </span>
        <span>
          Failures <span className="tnum text-foreground">{formatNumber(data.summary.failures)}</span>
        </span>
      </div>
    </ChartCard>
  );
}

export function EfficiencyCard({ data, status, className }) {
  return (
    <ChartCard
      className={className}
      title="Database efficiency"
      description="Index usage, plan changes, growth and storage pressure per instance"
      status={status}
      emptyTitle="No instances"
      footer="Index usage and plan changes need server-level permissions the Windows service does not hold on customer Core databases; those rows are marked as an extension."
    >
      <div className="overflow-x-auto">
        <table className="w-full text-[11.5px]">
          <thead>
            <tr className="border-b border-border text-[10.5px] uppercase tracking-[0.06em] text-muted-foreground">
              <th className="py-1.5 pr-3 text-left font-medium">Instance</th>
              <th className="px-2 py-1.5 text-right font-medium">Index usage</th>
              <th className="px-2 py-1.5 text-right font-medium">Missing index candidates</th>
              <th className="px-2 py-1.5 text-right font-medium">Plan changes</th>
              <th className="px-2 py-1.5 text-right font-medium">Growth (7d)</th>
              <th className="px-2 py-1.5 text-right font-medium">Resource use</th>
              <th className="py-1.5 pl-2 text-right font-medium">Storage</th>
            </tr>
          </thead>
          <tbody>
            {(data.efficiency ?? []).map((row) => (
              <tr key={row.instanceId} className="border-b border-border/60 last:border-0">
                <td className="py-1.5 pr-3">
                  <p className="text-foreground">{row.instanceName}</p>
                  <p className="text-[10.5px] text-muted-foreground">{DB_ENGINE_LABEL[row.engine] ?? row.engine}</p>
                </td>
                <td className="tnum px-2 py-1.5 text-right text-foreground">{Math.round(row.indexUsagePct)}%</td>
                <td className="tnum px-2 py-1.5 text-right text-muted-foreground">{formatNumber(row.missingIndexCandidates)}</td>
                <td className="tnum px-2 py-1.5 text-right text-muted-foreground">{formatNumber(row.planChanges24h)}</td>
                <td className="tnum px-2 py-1.5 text-right text-muted-foreground">{row.growthGb7d} GB</td>
                <td className="tnum px-2 py-1.5 text-right text-muted-foreground">{Math.round(row.resourceUtilisation)}%</td>
                <td className="py-1.5 pl-2 text-right">
                  <span className={row.storagePressure ? "text-warning" : "text-muted-foreground"}>{row.storagePressure ? "Under pressure" : "Normal"}</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </ChartCard>
  );
}