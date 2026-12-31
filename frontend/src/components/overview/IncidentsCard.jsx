import { Link } from "@tanstack/react-router";
import { ArrowUpRight } from "lucide-react";
import { ChartCard } from "@/components/monitoring/ChartCard";
import { SeverityBadge } from "@/components/monitoring/SeverityBadge";
import { EmptyState } from "@/components/monitoring/StateBlocks";
import { COMPONENT_LABEL } from "@/lib/monitoring/contracts";
import { customerName } from "@/lib/monitoring/lookup";
import { formatAge } from "@/lib/format";

export function IncidentsCard({ incidents, clinics, now, onSelect, status = "ready" }) {
  const open = incidents.filter((incident) => incident.status === "open");

  return (
    <ChartCard
      title="Active incidents"
      description="Detected automatically from telemetry thresholds"
      tooltip="Incidents open right now. Detection only: assignment, acknowledgement and resolution workflows are not part of this console."
      status={status}
      skeletonRows={3}
      actions={
        <Link to="/incidents" className="inline-flex items-center gap-1 rounded px-1 text-[11px] font-medium text-muted-foreground transition-colors hover:text-foreground">
          View all <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
        </Link>
      }
    >
      {open.length === 0 ? (
        <EmptyState title="No active incidents" description="Every monitored component is inside its thresholds." />
      ) : (
        <ul className="divide-y divide-border/60">
          {open.slice(0, 5).map((incident) => (
            <li key={incident.id}>
              <button
                type="button"
                onClick={() => onSelect?.(incident)}
                className="flex w-full flex-col gap-1 py-2 text-left transition-colors hover:bg-accent/40 focus-visible:bg-accent/50 focus-visible:outline-none"
              >
                <span className="flex items-center gap-2">
                  <SeverityBadge severity={incident.severity} />
                  <span className="min-w-0 flex-1 truncate text-[12px] font-medium text-foreground">{incident.title}</span>
                </span>
                <span className="flex items-center gap-1.5 text-[10.5px] text-muted-foreground">
                  <span className="truncate">{COMPONENT_LABEL[incident.component] ?? incident.component}</span>
                  <span aria-hidden="true">·</span>
                  <span className="truncate">{customerName(clinics, incident.customerId)}</span>
                  <span aria-hidden="true">·</span>
                  <span className="shrink-0">opened {formatAge(now - incident.startedAt)}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </ChartCard>
  );
}