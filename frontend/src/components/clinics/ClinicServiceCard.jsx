import { Link } from "@tanstack/react-router";
import { ArrowUpRight } from "lucide-react";
import { ChartCard } from "@/components/monitoring/ChartCard";
import { StatusBadge } from "@/components/monitoring/StatusBadge";
import { EmptyState } from "@/components/monitoring/StateBlocks";
import { LICENSE_STATUS_LABEL } from "@/lib/monitoring/contracts";
import { formatAge, formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";

/** The Windows installation(s) serving this clinic. */
export function ClinicServiceCard({ detail, now, status = "ready" }) {
  return (
    <ChartCard
      title="Windows service"
      description={detail.services.length === 0 ? "No installation registered" : `${detail.services.length} installation${detail.services.length === 1 ? "" : "s"}`}
      tooltip="The synchronization installation that manages this clinic. One installation can serve several clinics, so an outage here can affect more than one tenant."
      status={status}
      skeletonRows={3}
      actions={
        <Link to="/monitoring/windows-services" search={{ clinic: detail.clinic.id }} className="inline-flex items-center gap-1 text-[11px] font-medium text-primary hover:underline">
          Module <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
        </Link>
      }
    >
      {detail.services.length === 0 ? (
        <EmptyState title="No service" description="This clinic has no Windows synchronization installation reporting." />
      ) : (
        <ul className="divide-y divide-border/60">
          {detail.services.map((service) => (
            <li key={service.id} className="py-2">
              <div className="flex items-center justify-between gap-2">
                <span className="min-w-0">
                  <span className="block truncate font-mono text-[11.5px] text-foreground">{service.hostname}</span>
                  <span className="block truncate text-[10.5px] text-muted-foreground">v{service.version} · {service.reason}</span>
                </span>
                <StatusBadge state={service.state} />
              </div>
              <div className="mt-1 grid grid-cols-2 gap-x-4 gap-y-0.5 text-[10.5px] text-muted-foreground sm:grid-cols-4">
                <span>Heartbeat: {service.lastHeartbeatAt ? formatAge(now - service.lastHeartbeatAt) : "never"}</span>
                <span>Last sync: {service.lastSyncAt ? formatAge(now - service.lastSyncAt) : "never"}</span>
                <span className={cn(service.coreConnectivity ? "text-success" : "text-danger")}>Core: {service.coreConnectivity ? "ok" : "down"}</span>
                <span className={cn(service.licenseStatus === "invalid" ? "text-danger" : "text-muted-foreground")}>
                  License: {LICENSE_STATUS_LABEL[service.licenseStatus] ?? service.licenseStatus}
                </span>
              </div>
              <div className="mt-1 text-[10.5px] text-muted-foreground">
                CPU {formatNumber(service.resources.cpu)}% · memory {formatNumber(service.resources.memory)}% · disk free {formatNumber(service.resources.diskFreeGb)} GB
              </div>
            </li>
          ))}
        </ul>
      )}
    </ChartCard>
  );
}