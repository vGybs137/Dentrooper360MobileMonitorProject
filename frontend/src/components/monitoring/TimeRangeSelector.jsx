import { TIME_RANGES } from "@/lib/monitoring/contracts";
import { cn } from "@/lib/utils";

export function TimeRangeSelector({ value, onChange, className }) {
  return (
    <div
      role="group"
      aria-label="Time range"
      className={cn("inline-flex items-center rounded border border-border bg-card p-0.5", className)}
    >
      {TIME_RANGES.map((range) => {
        const active = range.key === value;
        return (
          <button
            key={range.key}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(range.key)}
            className={cn(
              "h-6 rounded-[3px] px-2 text-[11px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring",
              active ? "bg-secondary text-foreground" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {range.label}
          </button>
        );
      })}
    </div>
  );
}