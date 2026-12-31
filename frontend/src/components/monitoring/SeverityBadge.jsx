import { cn } from "@/lib/utils";
import { SEVERITY, SEVERITY_LABEL } from "@/lib/monitoring/contracts";

/** Event severity is independent of component health. */
const SEVERITY_STYLES = {
  [SEVERITY.DEBUG]: "border-border bg-muted/60 text-muted-foreground",
  [SEVERITY.INFORMATION]: "border-info/30 bg-info/10 text-info",
  [SEVERITY.WARNING]: "border-warning/30 bg-warning/10 text-warning",
  [SEVERITY.ERROR]: "border-danger/30 bg-danger/10 text-danger",
  [SEVERITY.CRITICAL]: "border-danger bg-danger text-danger-foreground",
};

export const SEVERITY_DOT_STYLES = {
  [SEVERITY.DEBUG]: "bg-neutral",
  [SEVERITY.INFORMATION]: "bg-info",
  [SEVERITY.WARNING]: "bg-warning",
  [SEVERITY.ERROR]: "bg-danger",
  [SEVERITY.CRITICAL]: "bg-danger ring-2 ring-danger/25",
};

export function SeverityBadge({ severity = SEVERITY.INFORMATION, className }) {
  const style = SEVERITY_STYLES[severity] ?? SEVERITY_STYLES.information;
  return (
    <span
      className={cn(
        "inline-flex items-center rounded border px-1.5 py-0.5 text-[11px] font-medium leading-4",
        style,
        className,
      )}
    >
      {SEVERITY_LABEL[severity] ?? severity}
    </span>
  );
}

export function SeverityDot({ severity = SEVERITY.INFORMATION, className }) {
  return (
    <span
      aria-hidden="true"
      className={cn("inline-block h-1.5 w-1.5 shrink-0 rounded-full", SEVERITY_DOT_STYLES[severity] ?? SEVERITY_DOT_STYLES.information, className)}
    />
  );
}