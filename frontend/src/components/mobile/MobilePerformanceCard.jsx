import { ChartCard } from "@/components/monitoring/ChartCard";
import { EmptyState } from "@/components/monitoring/StateBlocks";
import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";

/**
 * Mobile performance distributions.
 *
 * Percentiles come from raw samples. A metric with fewer than 20 samples is
 * reported as insufficient rather than presented as a reliable percentile.
 */
export function MobilePerformanceCard({ data, status = "ready" }) {
  const rows = data.performance;

  return (
    <ChartCard
      title="Performance distributions"
      description="P50 / P95 / P99 from raw client samples"
      tooltip="Startup, screen load, navigation, API request, local query and synchronization durations. Percentiles are never averaged from other percentiles."
      status={status}
      skeletonRows={6}
    >
      {rows.every((row) => row.count === 0) ? (
        <EmptyState title="No performance samples" description="No client performance telemetry in this window." />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b border-border">
                {["Metric", "Samples", "P50", "P95", "P99", "iOS P95", "Android P95"].map((header, index) => (
                  <th key={header} scope="col" className={cn("whitespace-nowrap px-2 py-1.5 text-[10.5px] font-medium uppercase tracking-[0.05em] text-muted-foreground", index > 0 && "text-right")}>
                    {header}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.metric} className="border-b border-border/60 last:border-0">
                  <td className="px-2 py-1.5 text-[12px] text-foreground">{row.label}</td>
                  <td className="tnum px-2 py-1.5 text-right text-[11.5px] text-muted-foreground">{row.count}</td>
                  {row.sufficient ? (
                    <>
                      <td className="tnum px-2 py-1.5 text-right text-[11.5px]">{formatNumber(row.p50)} ms</td>
                      <td className="tnum px-2 py-1.5 text-right text-[11.5px]">{formatNumber(row.p95)} ms</td>
                      <td className="tnum px-2 py-1.5 text-right text-[11.5px]">{formatNumber(row.p99)} ms</td>
                      <td className="tnum px-2 py-1.5 text-right text-[11.5px] text-muted-foreground">{formatNumber(row.byPlatform[0]?.p95 ?? 0)} ms</td>
                      <td className="tnum px-2 py-1.5 text-right text-[11.5px] text-muted-foreground">{formatNumber(row.byPlatform[1]?.p95 ?? 0)} ms</td>
                    </>
                  ) : (
                    <td colSpan={5} className="px-2 py-1.5 text-right text-[11px] text-muted-foreground">
                      Insufficient samples ({row.count})
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="mt-2 text-[10.5px] leading-relaxed text-muted-foreground">
        Frame rate, dropped frames, memory profiling, battery profiling and freeze detection are not collected by this console.
      </p>
    </ChartCard>
  );
}