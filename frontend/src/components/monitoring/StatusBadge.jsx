import { cn } from "@/lib/utils";
import { HEALTH, HEALTH_LABEL } from "@/lib/monitoring/contracts";

/** Semantic colours for the five system health states. */
export const HEALTH_BADGE_STYLES = {
  [HEALTH.HEALTHY]: "border-success/30 bg-success/10 text-success",
  [HEALTH.DEGRADED]: "border-warning/30 bg-warning/10 text-warning",
  [HEALTH.UNHEALTHY]: "border-danger/30 bg-danger/10 text-danger",
  [HEALTH.UNREACHABLE]: "border-violet/30 bg-violet/10 text-violet",
  [HEALTH.UNKNOWN]: "border-neutral/30 bg-neutral/10 text-neutral",
};

export const HEALTH_DOT_STYLES = {
  [HEALTH.HEALTHY]: "bg-success",
  [HEALTH.DEGRADED]: "bg-warning",
  [HEALTH.UNHEALTHY]: "bg-danger",
  [HEALTH.UNREACHABLE]: "bg-violet",
  [HEALTH.UNKNOWN]: "bg-neutral",
};

export const HEALTH_TEXT_STYLES = {
  [HEALTH.HEALTHY]: "text-success",
  [HEALTH.DEGRADED]: "text-warning",
  [HEALTH.UNHEALTHY]: "text-danger",
  [HEALTH.UNREACHABLE]: "text-violet",
  [HEALTH.UNKNOWN]: "text-neutral",
};

export function StatusDot({ state = HEALTH.UNKNOWN, className, pulse = false }) {
  return (
    <span
      aria-hidden="true"
      className={cn("inline-block h-1.5 w-1.5 shrink-0 rounded-full", HEALTH_DOT_STYLES[state] ?? HEALTH_DOT_STYLES.unknown, pulse && "animate-pulse", className)}
    />
  );
}

export function StatusBadge({ state = HEALTH.UNKNOWN, label, stale = false, className, showDot = true }) {
  const resolved = HEALTH_BADGE_STYLES[state] ? state : HEALTH.UNKNOWN;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded border px-1.5 py-0.5 text-[11px] font-medium leading-4",
        HEALTH_BADGE_STYLES[resolved],
        className,
      )}
    >
      {showDot ? <StatusDot state={resolved} /> : null}
      {label ?? HEALTH_LABEL[resolved]}
      {stale ? <span className="text-[10px] font-normal opacity-80">· stale</span> : null}
    </span>
  );
}