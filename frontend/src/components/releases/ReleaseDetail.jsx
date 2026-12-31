import { Link } from "@tanstack/react-router";
import { DetailPanel, DetailRow, DetailSection } from "@/components/monitoring/DetailPanel";
import { StatusBadge } from "@/components/monitoring/StatusBadge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { RELEASE_COMPONENT_LABEL, RELEASE_STATUS_LABEL } from "@/lib/monitoring/contracts";
import { formatDate, formatNumber, formatPercent } from "@/lib/format";
import { cn } from "@/lib/utils";

export function ReleaseDetailPanel({ detail, open, onOpenChange, comparison, onCompareChange }) {
  if (!detail) return null;
  const { release } = detail;

  return (
    <DetailPanel
      open={open}
      onOpenChange={onOpenChange}
      title={`${release.componentLabel} ${release.version}`}
      description={`Build ${release.build} · first observed ${formatDate(release.firstObservedAt)}`}
      badge={<StatusBadge state={release.status === "current" ? "healthy" : "unknown"} label={RELEASE_STATUS_LABEL[release.status] ?? release.status} />}
      className="sm:max-w-[560px]"
      footer={
        <div className="flex flex-wrap gap-3 text-[11px]">
          <Link to="/monitoring/releases" search={{ compare: release.component }} className="text-primary hover:underline">
            Compare this component
          </Link>
          <Link to="/monitoring/crashes" className="text-primary hover:underline">
            Crash groups
          </Link>
        </div>
      }
    >
      <DetailSection title="Release">
        <DetailRow label="Component">{release.componentLabel}</DetailRow>
        <DetailRow label="Version" mono>
          {release.version}
        </DetailRow>
        <DetailRow label="Build" mono>
          {release.build}
        </DetailRow>
        <DetailRow label="Released">{release.releasedAt ? formatDate(release.releasedAt) : "Not reported"}</DetailRow>
        <DetailRow label="First observed">{formatDate(release.firstObservedAt)}</DetailRow>
        <DetailRow label="Reporting">{formatNumber(release.reportingCount)} devices / instances</DetailRow>
        <DetailRow label="Adoption">{release.adoptionPct === null ? "—" : formatPercent(release.adoptionPct, 1)}</DetailRow>
      </DetailSection>

      <DetailSection title="Health">
        <DetailRow label="Error rate">{release.errorRate === null ? "No samples" : formatPercent(release.errorRate, 2)}</DetailRow>
        <DetailRow label="Synchronization success">{release.syncSuccessRate === null ? "No samples" : formatPercent(release.syncSuccessRate, 2)}</DetailRow>
        <DetailRow label="Crash-free sessions">{release.crashFreeSessions === null ? "Not applicable" : formatPercent(release.crashFreeSessions, 2)}</DetailRow>
        <DetailRow label="Startup P95">{release.startupP95 === null ? "Not applicable" : `${formatNumber(Math.round(release.startupP95))} ms`}</DetailRow>
        <DetailRow label="API P95">{release.apiLatencyP95 === null ? "Not applicable" : `${formatNumber(Math.round(release.apiLatencyP95))} ms`}</DetailRow>
        <DetailRow label="Synchronization P95">{release.syncDurationP95 === null ? "Not applicable" : `${formatNumber(Math.round(release.syncDurationP95))} ms`}</DetailRow>
        <DetailRow label="Samples" mono>
          {formatNumber(release.samples)}
        </DetailRow>
      </DetailSection>

      <DetailSection title="Comparison">
        <div className="mb-2 grid grid-cols-2 gap-2">
          <Select value={comparison?.baselineId ?? ""} onValueChange={(value) => onCompareChange?.({ baselineId: value })}>
            <SelectTrigger className="h-8 text-[11.5px]">
              <SelectValue placeholder="Baseline" />
            </SelectTrigger>
            <SelectContent>
              {detail.comparison.siblings.map((option) => (
                <SelectItem key={option.value} value={option.value} className="text-[11.5px]">
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={release.id} disabled>
            <SelectTrigger className="h-8 text-[11.5px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={release.id} className="text-[11.5px]">
                {release.version}
              </SelectItem>
            </SelectContent>
          </Select>
        </div>
        <p className="text-[10.5px] leading-relaxed text-muted-foreground">
          Choose a baseline on the Releases page to compare error frequency, latency, synchronization duration, crash frequency and startup side by side with sample sizes.
        </p>
      </DetailSection>

      <DetailSection title="Known regressions">
        {detail.regressions.length === 0 ? (
          <p className="text-[11px] text-muted-foreground">No regression is attributed to this release.</p>
        ) : (
          detail.regressions.map((regression) => (
            <div key={regression.id} className="border-b border-border/60 py-1.5 last:border-0">
              <p className="text-[11.5px] text-foreground">{regression.metric}</p>
              <p className="text-[10.5px] text-muted-foreground">
                {regression.state === "detected"
                  ? `${regression.percentageChange > 0 ? "+" : ""}${formatPercent(regression.percentageChange ?? 0, 1)} against baseline · ${formatNumber(regression.sampleSize)} samples`
                  : `Not evaluated: ${formatNumber(regression.sampleSize)} of ${formatNumber(regression.minSamples)} samples`}
              </p>
            </div>
          ))
        )}
      </DetailSection>

      {detail.crashGroups.length > 0 ? (
        <DetailSection title="Crash groups on this version">
          {detail.crashGroups.map((group) => (
            <DetailRow key={group.id} label={group.message} mono={false}>
              {formatNumber(group.occurrences)} · {formatNumber(group.deviceCount)} devices
            </DetailRow>
          ))}
        </DetailSection>
      ) : null}

      <DetailSection title="Related records">
        <DetailRow label="Traces on this version">{detail.traces.length}</DetailRow>
        <DetailRow label="Component events">
          {detail.relatedEvents.length > 0 ? (
            <Link to="/monitoring/live-events" className="text-primary hover:underline">
              {detail.relatedEvents.length} events
            </Link>
          ) : (
            "None"
          )}
        </DetailRow>
        <DetailRow label="Component">{RELEASE_COMPONENT_LABEL[release.component] ?? release.component}</DetailRow>
      </DetailSection>
    </DetailPanel>
  );
}

const COMPARISON_STATE_STYLE = {
  worse: "text-danger",
  stable: "text-foreground",
  informational: "text-muted-foreground",
  insufficient_samples: "text-muted-foreground",
};

export function ReleaseComparison({ comparison, status }) {
  if (!comparison) return null;
  return (
    <section className="rounded-md border border-border bg-card">
      <header className="border-b border-border px-4 py-3">
        <h2 className="text-[13px] font-semibold tracking-tight text-foreground">Release comparison · {comparison.componentLabel}</h2>
        <p className="mt-0.5 text-[11px] text-muted-foreground">
          {comparison.baseline.version} (baseline) against {comparison.current.version}. {comparison.note}
        </p>
      </header>
      <div className="overflow-x-auto">
        <table className="w-full text-[11.5px]">
          <thead>
            <tr className="border-b border-border text-[10.5px] uppercase tracking-[0.06em] text-muted-foreground">
              <th className="px-4 py-2 text-left font-medium">Metric</th>
              <th className="px-3 py-2 text-right font-medium">Baseline</th>
              <th className="px-3 py-2 text-right font-medium">Current</th>
              <th className="px-3 py-2 text-right font-medium">Change</th>
              <th className="px-3 py-2 text-right font-medium">Samples</th>
              <th className="px-4 py-2 text-right font-medium">Verdict</th>
            </tr>
          </thead>
          <tbody className={status === "loading" ? "opacity-60" : undefined}>
            {comparison.rows.map((row) => (
              <tr key={row.key} className="border-b border-border/60 last:border-0">
                <td className="px-4 py-1.5 text-foreground">
                  {row.label} {row.unit ? <span className="text-[10.5px] text-muted-foreground">({row.unit})</span> : null}
                </td>
                <td className="tnum px-3 py-1.5 text-right text-muted-foreground">{row.baseline === null ? "—" : formatNumber(Math.round(row.baseline * 100) / 100)}</td>
                <td className="tnum px-3 py-1.5 text-right text-foreground">{row.current === null ? "—" : formatNumber(Math.round(row.current * 100) / 100)}</td>
                <td className={cn("tnum px-3 py-1.5 text-right", COMPARISON_STATE_STYLE[row.state])}>
                  {row.percentageChange === null ? "—" : `${row.percentageChange > 0 ? "+" : ""}${formatPercent(row.percentageChange, 1)}`}
                </td>
                <td className="tnum px-3 py-1.5 text-right text-muted-foreground">
                  {formatNumber(row.sampleSize)}
                  <span className="text-[10px]"> / min {formatNumber(row.minSamples)}</span>
                </td>
                <td className={cn("px-4 py-1.5 text-right", COMPARISON_STATE_STYLE[row.state])}>
                  {row.state === "insufficient_samples"
                    ? "Insufficient data"
                    : row.state === "informational"
                      ? "Reported, not a signal"
                      : row.state === "worse"
                        ? "Worse"
                        : "Stable"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="border-t border-border px-4 py-2 text-[10.5px] leading-relaxed text-muted-foreground">
        A release with more traffic is not worse for that reason: every metric is a rate or percentile over its own denominator, and a verdict is withheld below the minimum sample size.
      </p>
    </section>
  );
}