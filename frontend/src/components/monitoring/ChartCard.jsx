import { InfoTooltip } from "@/components/monitoring/InfoTooltip";
import { EmptyState, ErrorState, LoadingSkeleton, UnavailableState } from "@/components/monitoring/StateBlocks";
import { cn } from "@/lib/utils";

/**
 * Card frame for every chart and list section. `status` centralises the
 * loading / empty / error / unavailable treatment so no surface invents its own.
 */
export function ChartCard({
  title,
  description,
  tooltip,
  actions,
  status = "ready",
  emptyTitle,
  emptyDescription,
  errorMessage,
  unavailableMessage,
  skeletonRows = 4,
  footer,
  className,
  bodyClassName,
  children,
}) {
  const showBody = status === "ready";

  return (
    <section className={cn("flex flex-col rounded-md border border-border bg-card", className)}>
      <header className="flex items-start justify-between gap-3 border-b border-border px-4 py-3">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <h2 className="truncate text-[13px] font-semibold tracking-tight text-foreground">{title}</h2>
            {tooltip ? <InfoTooltip label={`${title} definition`}>{tooltip}</InfoTooltip> : null}
          </div>
          {description ? <p className="mt-0.5 truncate text-[11px] text-muted-foreground">{description}</p> : null}
        </div>
        {actions ? <div className="flex shrink-0 items-center gap-1.5">{actions}</div> : null}
      </header>

      <div className={cn("flex-1 px-4 py-3", bodyClassName)}>
        {status === "loading" ? <LoadingSkeleton rows={skeletonRows} /> : null}
        {status === "error" ? <ErrorState message={errorMessage} /> : null}
        {status === "unavailable" ? <UnavailableState message={unavailableMessage} /> : null}
        {status === "empty" ? <EmptyState title={emptyTitle ?? "No data in this range"} description={emptyDescription} /> : null}
        {showBody ? children : null}
      </div>

      {footer ? <div className="border-t border-border px-4 py-2 text-[11px] text-muted-foreground">{footer}</div> : null}
    </section>
  );
}