import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";

const ALL = "__all__";

/**
 * Compact labelled filter. `options` is [{ value, label, count? }].
 * Selecting the "all" entry calls `onChange(null)`.
 */
export function FilterSelect({ label, value, onChange, options = [], allLabel = "All", className, disabled = false }) {
  return (
    <Select value={value ?? ALL} onValueChange={(next) => onChange(next === ALL ? null : next)} disabled={disabled}>
      <SelectTrigger
        aria-label={label}
        className={cn("h-7 gap-1.5 border-border bg-card px-2 text-[11.5px] focus:ring-1", className ?? "w-[168px]")}
      >
        <SelectValue placeholder={allLabel} />
      </SelectTrigger>
      <SelectContent align="end" className="max-h-[300px]">
        <SelectItem value={ALL} className="text-[12px]">
          {allLabel}
        </SelectItem>
        {options.map((option) => (
          <SelectItem key={option.value} value={option.value} className="text-[12px]">
            {option.label}
            {option.count !== undefined ? <span className="ml-1.5 text-muted-foreground">{option.count}</span> : null}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

/** Multi-select chips for severity and source filters. */
export function ToggleChips({ label, options = [], values = [], onChange, className }) {
  const toggle = (value) => {
    const next = values.includes(value) ? values.filter((item) => item !== value) : [...values, value];
    onChange(next);
  };

  return (
    <div role="group" aria-label={label} className={cn("flex flex-wrap items-center gap-1", className)}>
      {options.map((option) => {
        const active = values.includes(option.value);
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={active}
            onClick={() => toggle(option.value)}
            className={cn(
              "inline-flex h-6 items-center gap-1 rounded border px-1.5 text-[11px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring",
              active ? "border-primary/40 bg-primary/10 text-primary" : "border-border bg-card text-muted-foreground hover:text-foreground",
            )}
          >
            {option.color ? <span className={cn("h-1.5 w-1.5 rounded-full", option.color)} aria-hidden="true" /> : null}
            {option.label}
            {option.count !== undefined ? <span className="tnum text-muted-foreground">{option.count}</span> : null}
          </button>
        );
      })}
    </div>
  );
}