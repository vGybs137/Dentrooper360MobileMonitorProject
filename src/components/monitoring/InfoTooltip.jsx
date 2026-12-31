import { Info } from "lucide-react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

/**
 * Metric / definition tooltip. The trigger is a real button so it is reachable
 * by keyboard, which is why KPI cards are not themselves links.
 */
export function InfoTooltip({ label, children, side = "top", className }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          aria-label={typeof label === "string" ? label : "More information"}
          className={cn(
            "inline-flex h-4 w-4 items-center justify-center rounded-full text-muted-foreground/70 transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring",
            className,
          )}
        >
          <Info className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </TooltipTrigger>
      <TooltipContent side={side} className="max-w-[280px] rounded border border-border bg-popover px-2.5 py-2 text-[11px] font-normal leading-relaxed text-popover-foreground shadow-md">
        {children ?? label}
      </TooltipContent>
    </Tooltip>
  );
}