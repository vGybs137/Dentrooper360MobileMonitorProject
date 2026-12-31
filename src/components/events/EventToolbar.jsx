import { Pause, Play, Radio } from "lucide-react";
import { FilterSelect } from "@/components/monitoring/FilterSelect";
import { SearchInput } from "@/components/monitoring/SearchInput";
import { ToggleChips } from "@/components/monitoring/FilterSelect";
import { ClinicFilter } from "@/components/monitoring/ClinicFilter";
import { SEVERITY_DOT_STYLES } from "@/components/monitoring/SeverityBadge";
import { SEVERITY_LEVELS } from "@/lib/monitoring/views/events";
import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";

const BUTTON =
  "inline-flex h-7 items-center gap-1.5 rounded border border-border px-2 text-[11px] font-medium text-foreground transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring";

/** Filter and control bar for the live feed. */
export function EventToolbar({
  data,
  filters,
  onFilterChange,
  customerId,
  onCustomerChange,
  paused,
  onTogglePause,
  follow,
  onToggleFollow,
}) {
  const severityOptions = SEVERITY_LEVELS.map((severity) => ({
    value: severity,
    label: severity.charAt(0).toUpperCase() + severity.slice(1),
    count: data.severityCounts.find((entry) => entry.key === severity)?.count ?? 0,
    color: SEVERITY_DOT_STYLES[severity],
  }));

  return (
    <section aria-label="Live event filters" className="rounded-md border border-border bg-card">
      <div className="flex flex-wrap items-center gap-1.5 border-b border-border px-4 py-2.5">
        <ToggleChips
          label="Severity"
          options={severityOptions}
          values={filters.severities ?? []}
          onChange={(values) => onFilterChange({ severities: values })}
        />
        <span className="mx-1 hidden h-4 w-px bg-border sm:block" aria-hidden="true" />
        <ToggleChips
          label="Source"
          options={data.sourceCounts.map((entry) => ({ value: entry.key, label: entry.label, count: entry.count }))}
          values={filters.sources ?? []}
          onChange={(values) => onFilterChange({ sources: values })}
        />
      </div>

      <div className="flex flex-wrap items-center gap-1.5 px-4 py-2.5">
        <SearchInput
          value={filters.search ?? ""}
          onChange={(value) => onFilterChange({ search: value })}
          placeholder="Search messages, codes, correlation IDs"
          className="w-[260px]"
        />
        <ClinicFilter value={customerId} onChange={onCustomerChange} clinics={data.clinicsForFilter} />
        <FilterSelect
          label="Event type"
          value={filters.eventType}
          onChange={(value) => onFilterChange({ eventType: value })}
          options={data.facets.eventTypes.map((entry) => ({ value: entry.value, label: entry.value, count: entry.count }))}
          allLabel="Any event type"
          className="w-[190px]"
        />

        <span className="ml-auto flex items-center gap-1.5">
          <button type="button" onClick={onTogglePause} className={cn(BUTTON, paused && "border-warning/40 bg-warning/10 text-warning")} aria-pressed={paused}>
            {paused ? <Play className="h-3 w-3" aria-hidden="true" /> : <Pause className="h-3 w-3" aria-hidden="true" />}
            {paused ? "Resume view" : "Pause view"}
          </button>
          <button type="button" onClick={onToggleFollow} className={cn(BUTTON, follow && "border-primary/40 bg-primary/10 text-primary")} aria-pressed={follow}>
            <Radio className="h-3 w-3" aria-hidden="true" />
            Follow newest
          </button>
          <span className="tnum text-[11px] text-muted-foreground">{formatNumber(data.total)} events</span>
        </span>
      </div>

      {paused ? (
        <p className="border-t border-warning/20 bg-warning/10 px-4 py-1.5 text-[10.5px] leading-relaxed text-warning">
          The view is paused. The simulated system keeps running and the buffer keeps moving — resume to catch up with the newest events.
        </p>
      ) : null}
    </section>
  );
}