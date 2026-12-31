import { Link } from "@tanstack/react-router";
import { ChartCard } from "@/components/monitoring/ChartCard";
import { formatClock, formatNumber, formatPercent } from "@/lib/format";
import { cn } from "@/lib/utils";

/** Full regression record: metric, component, change, window, samples, method. */
export function RegressionTable({ regressions, status, title = "Performance regressions", emptyTitle = "No regressions detected" }) {
  const rows = [...regressions.detected, ...regressions.insufficient];

  return (
    <ChartCard
      title={title}
      description="Detected changes and verdicts withheld for sample size. The detection method is stated, never implied."
      status={status}
      emptyTitle={emptyTitle}
      footer={regressions.note}
    >
      <div className="overflow-x-auto">
        <table className="w-full text-[11.5px]">
          <thead>
            <tr className="border-b border-border text-[10.5px] uppercase tracking-[0.06em] text-muted-foreground">
              <th className="py-1.5 pr-3 text-left font-medium">Metric</th>
              <th className="px-2 py-1.5 text-left font-medium">Component</th>
              <th className="px-2 py-1.5 text-right font-medium">Baseline</th>
              <th className="px-2 py-1.5 text-right font-medium">Observed</th>
              <th className="px-2 py-1.5 text-right font-medium">Change</th>
              <th className="px-2 py-1.5 text-right font-medium">Samples</th>
              <th className="px-2 py-1.5 text-left font-medium">Evaluation</th>
              <th className="py-1.5 pl-2 text-right font-medium">Detected</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id} className="border-b border-border/60 last:border-0">
                <td className="py-1.5 pr-3">
                  <p className="text-foreground">{row.metric}</p>
                  <p className="max-w-[280px] truncate text-[10.5px] text-muted-foreground">{row.evidence[0]}</p>
                </td>
                <td className="px-2 py-1.5 text-muted-foreground">{row.component}</td>
                <td className="tnum px-2 py-1.5 text-right text-muted-foreground">{row.baseline === null ? "—" : formatNumber(Math.round(row.baseline * 100) / 100)}</td>
                <td className="tnum px-2 py-1.5 text-right text-foreground">{row.observed === null ? "—" : formatNumber(Math.round(row.observed * 100) / 100)}</td>
                <td className={cn("tnum px-2 py-1.5 text-right", row.state === "detected" ? "text-danger" : "text-muted-foreground")}>
                  {row.percentageChange === null ? "—" : `${row.percentageChange > 0 ? "+" : ""}${formatPercent(row.percentageChange, 1)}`}
                </td>
                <td className="tnum px-2 py-1.5 text-right text-muted-foreground">
                  {formatNumber(row.sampleSize)}
                  <span className="text-[10px]"> / min {formatNumber(row.minSamples)}</span>
                </td>
                <td className="px-2 py-1.5 text-[10.5px] text-muted-foreground">{row.evaluationPeriod}</td>
                <td className="py-1.5 pl-2 text-right">
                  <span className={cn("rounded border px-1.5 py-0.5 text-[10.5px]", row.state === "detected" ? "border-danger/30 bg-danger/10 text-danger" : "border-border bg-muted/60 text-muted-foreground")}>
                    {row.state === "detected" ? "Detected" : "Insufficient data"}
                  </span>
                  <p className="mt-0.5 text-[10px] text-muted-foreground">{formatClock(row.detectedAt)}</p>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-[10.5px] leading-relaxed text-muted-foreground">
        Detection is a threshold shift over an explicit evaluation window with a minimum sample size. It is not a statistical significance test, and no regression is
        attributed to a release without one.
      </p>
    </ChartCard>
  );
}

/** Compact regression strip for a component dashboard. */
export function RegressionCard({ regressions, component, status, className }) {
  const rows = regressions.filter((row) => !component || row.component === component);
  const detected = rows.filter((row) => row.state === "detected");
  return (
    <ChartCard
      className={className}
      title="Regressions"
      description="Performance changes attributed to this component"
      status={status}
      emptyTitle="No regressions for this component"
      actions={
        <Link to="/monitoring/releases" className="text-[11px] text-primary hover:underline">
          All releases
        </Link>
      }
    >
      {detected.length === 0 ? (
        <p className="text-[11px] text-muted-foreground">Every monitored metric for this component is inside its threshold.</p>
      ) : (
        <div className="divide-y divide-border/60">
          {detected.slice(0, 5).map((row) => (
            <div key={row.id} className="flex items-center justify-between gap-2 py-1.5 text-[11.5px]">
              <span className="min-w-0 flex-1 truncate text-foreground">{row.metric}</span>
              <span className="tnum text-[11px] text-muted-foreground">{formatNumber(row.sampleSize)} samples</span>
              <span className="tnum font-medium text-danger">{row.percentageChange === null ? "—" : `${row.percentageChange > 0 ? "+" : ""}${formatPercent(row.percentageChange, 1)}`}</span>
            </div>
          ))}
        </div>
      )}
    </ChartCard>
  );
}