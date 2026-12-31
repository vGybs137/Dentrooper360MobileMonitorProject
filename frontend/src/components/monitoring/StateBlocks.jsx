import { AlertTriangle, Inbox, Loader2, RefreshCw, WifiOff } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

export function LoadingSkeleton({ rows = 4, className }) {
  return (
    <div className={cn("space-y-2", className)} role="status" aria-label="Loading data">
      {Array.from({ length: rows }).map((_, index) => (
        <Skeleton key={index} className="h-4 w-full" style={{ opacity: 1 - index * 0.15 }} />
      ))}
    </div>
  );
}

export function ChartSkeleton({ height = 220 }) {
  return (
    <div className="flex items-end gap-1.5" style={{ height }} role="status" aria-label="Loading chart">
      {Array.from({ length: 24 }).map((_, index) => (
        <Skeleton key={index} className="w-full" style={{ height: `${25 + ((index * 37) % 65)}%` }} />
      ))}
    </div>
  );
}

export function EmptyState({ title = "Nothing to show", description, icon: Icon = Inbox, className, action }) {
  return (
    <div className={cn("flex flex-col items-center justify-center gap-1.5 px-4 py-8 text-center", className)}>
      <Icon className="h-4 w-4 text-muted-foreground/70" aria-hidden="true" />
      <p className="text-[12px] font-medium text-foreground">{title}</p>
      {description ? <p className="max-w-xs text-[11px] leading-relaxed text-muted-foreground">{description}</p> : null}
      {action}
    </div>
  );
}

export function ErrorState({ message = "This data could not be loaded.", onRetry, className }) {
  return (
    <div className={cn("flex flex-col items-center justify-center gap-1.5 px-4 py-8 text-center", className)} role="alert">
      <AlertTriangle className="h-4 w-4 text-danger" aria-hidden="true" />
      <p className="text-[12px] font-medium text-foreground">Unable to load</p>
      <p className="max-w-xs text-[11px] leading-relaxed text-muted-foreground">{message}</p>
      {onRetry ? (
        <button
          type="button"
          onClick={onRetry}
          className="mt-1 inline-flex items-center gap-1 rounded border border-border px-2 py-1 text-[11px] font-medium text-foreground transition-colors hover:bg-accent"
        >
          <RefreshCw className="h-3 w-3" aria-hidden="true" /> Retry
        </button>
      ) : null}
    </div>
  );
}

export function UnavailableState({ message = "Telemetry for this component is not available.", className }) {
  return (
    <div className={cn("flex flex-col items-center justify-center gap-1.5 px-4 py-8 text-center", className)}>
      <WifiOff className="h-4 w-4 text-neutral" aria-hidden="true" />
      <p className="text-[12px] font-medium text-foreground">Data unavailable</p>
      <p className="max-w-xs text-[11px] leading-relaxed text-muted-foreground">{message}</p>
    </div>
  );
}

/** Shown whenever telemetry is older than the freshness threshold. */
export function StaleIndicator({ label = "Telemetry delayed", className, detail }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded border border-warning/30 bg-warning/10 px-1.5 py-0.5 text-[11px] font-medium text-warning",
        className,
      )}
      title={detail}
    >
      <AlertTriangle className="h-3 w-3" aria-hidden="true" />
      {label}
    </span>
  );
}

export function SimulatedBadge({ className, compact = false }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded border border-violet/30 bg-violet/10 px-1.5 py-0.5 text-[11px] font-medium text-violet",
        className,
      )}
      title="All figures on this screen are produced by the local simulation engine. No production telemetry is connected."
    >
      <span className="h-1.5 w-1.5 rounded-full bg-violet" aria-hidden="true" />
      {compact ? "Simulated" : "Simulated data"}
    </span>
  );
}

export function InlineSpinner({ className, label = "Working" }) {
  return <Loader2 className={cn("h-3.5 w-3.5 animate-spin text-muted-foreground", className)} aria-label={label} />;
}