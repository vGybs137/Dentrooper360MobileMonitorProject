import { ClinicFilter } from "@/components/monitoring/ClinicFilter";
import { StaleIndicator } from "@/components/monitoring/StateBlocks";
import { TimeRangeSelector } from "@/components/monitoring/TimeRangeSelector";
import { DISPLAY_TIME_ZONE, formatAge, formatClock, formatDateTime } from "@/lib/format";

export function OverviewHeader({ overview, rangeKey, onRangeChange, customerId, onCustomerChange, now }) {
  const { range, scope, telemetry, clinics } = overview;
  const age = telemetry?.ageMs ?? 0;

  return (
    <div className="flex flex-col gap-3 border-b border-border pb-3 lg:flex-row lg:items-end lg:justify-between">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-[17px] font-semibold tracking-tight text-foreground">System overview</h1>
          {telemetry?.paused ? (
            <span className="rounded border border-border bg-muted px-1.5 py-0.5 text-[10.5px] font-medium text-muted-foreground">Simulation paused</span>
          ) : null}
          {telemetry?.stale ? <StaleIndicator label={`Telemetry ${formatAge(age)}`} /> : null}
        </div>
        <p className="mt-1 text-[11.5px] leading-relaxed text-muted-foreground">
          Whole-estate health for the Dentrooper 360 ecosystem · {scope.customerName ?? "All clinics"} · {range.label} window ·{" "}
          <span className="tnum">
            updated {formatClock(telemetry?.lastTelemetryAt ?? now)} {DISPLAY_TIME_ZONE}
          </span>
        </p>
        <p className="mt-0.5 text-[11px] text-muted-foreground/80">
          {formatDateTime(range.from)} – {formatDateTime(range.to)} {DISPLAY_TIME_ZONE} · {range.bucketMinutes}m buckets
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <ClinicFilter value={customerId} onChange={onCustomerChange} clinics={clinics} />
        <TimeRangeSelector value={rangeKey} onChange={onRangeChange} />
      </div>
    </div>
  );
}