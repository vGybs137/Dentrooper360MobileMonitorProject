import { Link } from "@tanstack/react-router";
import { ArrowUpRight } from "lucide-react";
import { InfoTooltip } from "@/components/monitoring/InfoTooltip";
import { HEALTH_DOT_STYLES } from "@/components/monitoring/StatusBadge";
import { cn } from "@/lib/utils";

const DELTA_TONES = {
  positive: "text-success",
  negative: "text-danger",
  neutral: "text-muted-foreground",
};

function DeltaPill({ delta }) {
  if (!delta) return null;
  return (
    <span className={cn("tnum inline-flex items-center gap-1 text-[11px] font-medium", DELTA_TONES[delta.tone] ?? DELTA_TONES.neutral)}>
      {delta.display}
    </span>
  );
}

/**
 * KPI card. Values are pre-formatted by the data layer so the same number is
 * shown in charts, tables and cards. `href` renders a drill-down affordance.
 */
export function KpiCard({ kpi }) {
  const hasState = Boolean(kpi.state);
  return (
    <div className="relative flex min-h-[104px] flex-col justify-between gap-3 rounded-md border border-border bg-card p-3.5">
      {hasState ? (
        <span
          aria-hidden="true"
          className={cn("absolute left-0 top-3 h-[calc(100%-24px)] w-[2px] rounded-full", HEALTH_DOT_STYLES[kpi.state])}
        />
      ) : null}
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <span className="text-[11px] font-medium uppercase tracking-[0.04em] text-muted-foreground">{kpi.label}</span>
          {kpi.tooltip ? <InfoTooltip label={`${kpi.label} definition`}>{kpi.tooltip}</InfoTooltip> : null}
        </div>
        {kpi.href ? (
          <Link
            to={kpi.href}
            aria-label={`Open ${kpi.label}`}
            className="rounded p-0.5 text-muted-foreground/60 transition-colors hover:bg-accent hover:text-foreground"
          >
            <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        ) : null}
      </div>
      <div>
        <div className="flex items-baseline gap-1.5">
          <span className="tnum text-[22px] font-semibold leading-none tracking-tight text-foreground">{kpi.display}</span>
          {kpi.unit ? <span className="text-[11px] font-medium text-muted-foreground">{kpi.unit}</span> : null}
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-muted-foreground">
          <DeltaPill delta={kpi.delta} />
          {kpi.context ? <span className="truncate">{kpi.context}</span> : null}
        </div>
      </div>
    </div>
  );
}