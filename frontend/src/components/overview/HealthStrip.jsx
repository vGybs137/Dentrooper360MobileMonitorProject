import { Link } from "@tanstack/react-router";
import { ArrowUpRight } from "lucide-react";
import { HEALTH_LABEL } from "@/lib/monitoring/contracts";
import { HEALTH_TEXT_STYLES, StatusDot } from "@/components/monitoring/StatusBadge";
import { formatAge } from "@/lib/format";
import { cn } from "@/lib/utils";

function HealthTile({ item, telemetryAgeMs }) {
  return (
    <Link
      to={item.href ?? "/"}
      className="group rounded-md border border-border bg-card p-3 transition-colors hover:border-border hover:bg-accent/40 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="truncate text-[10.5px] font-medium uppercase tracking-[0.05em] text-muted-foreground">{item.label}</span>
        <ArrowUpRight className="h-3 w-3 shrink-0 text-muted-foreground/50 opacity-0 transition-opacity group-hover:opacity-100" aria-hidden="true" />
      </div>
      <div className="mt-1.5 flex items-center gap-1.5">
        <StatusDot state={item.state} pulse={item.state === "unhealthy" || item.state === "unreachable"} />
        <span className={cn("text-[13px] font-semibold leading-none", HEALTH_TEXT_STYLES[item.state])}>{HEALTH_LABEL[item.state]}</span>
      </div>
      <p className="mt-1.5 line-clamp-2 text-[10.5px] leading-snug text-muted-foreground">{item.reason}</p>
      <p className="mt-1.5 text-[10px] text-muted-foreground/70">
        {item.stale ? "telemetry stale" : `telemetry ${formatAge(telemetryAgeMs)}`}
      </p>
    </Link>
  );
}

/** Overall health plus one tile per monitored component. */
export function HealthStrip({ health, telemetryAgeMs = 0 }) {
  const healthyCount = health.components.filter((item) => item.state === "healthy").length;
  const total = health.components.length;

  return (
    <section aria-label="System health">
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 xl:grid-cols-5">
        <div className="rounded-md border border-border bg-card p-3">
          <span className="text-[10.5px] font-medium uppercase tracking-[0.05em] text-muted-foreground">Overall system health</span>
          <div className="mt-1.5 flex items-center gap-1.5">
            <StatusDot state={health.overall} pulse={health.overall !== "healthy"} />
            <span className={cn("text-[13px] font-semibold leading-none", HEALTH_TEXT_STYLES[health.overall])}>{HEALTH_LABEL[health.overall]}</span>
          </div>
          <p className="mt-1.5 text-[10.5px] leading-snug text-muted-foreground">
            {healthyCount} of {total} components healthy
          </p>
          <p className="mt-1.5 text-[10px] text-muted-foreground/70">Rolled up from component telemetry</p>
        </div>

        {health.components.map((item) => (
          <HealthTile key={item.component} item={item} telemetryAgeMs={telemetryAgeMs} />
        ))}
      </div>
    </section>
  );
}