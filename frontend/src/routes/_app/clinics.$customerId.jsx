import { useState } from "react";
import { Link, createFileRoute } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { DEFAULT_RANGE } from "@/lib/monitoring/contracts";
import { useMonitoring } from "@/context/MonitoringProvider";
import { useMonitoringQuery } from "@/hooks/useMonitoringQuery";
import { PageHeader } from "@/components/layout/PageHeader";
import { KpiGrid } from "@/components/overview/KpiGrid";
import { StatusBadge } from "@/components/monitoring/StatusBadge";
import { TimeRangeSelector } from "@/components/monitoring/TimeRangeSelector";
import { ErrorState, LoadingSkeleton, SimulatedBadge, StaleIndicator } from "@/components/monitoring/StateBlocks";
import { ClinicSyncCard } from "@/components/clinics/ClinicSyncCard";
import { ClinicOutboxCard } from "@/components/clinics/ClinicOutboxCard";
import { ClinicServiceCard } from "@/components/clinics/ClinicServiceCard";
import { ClinicSecurityCard } from "@/components/clinics/ClinicSecurityCard";
import { ClinicDevicesCard } from "@/components/clinics/ClinicDevicesCard";
import { ClinicEventsCard } from "@/components/clinics/ClinicEventsCard";
import { DISPLAY_TIME_ZONE, formatClock, formatDateTime } from "@/lib/format";

export const Route = createFileRoute("/_app/clinics/$customerId")({
  component: ClinicDetailPage,
  head: ({ params }) => ({ meta: [{ title: `${params.customerId} · Clinic · Dentrooper 360` }] }),
});

function ClinicDetailPage() {
  const { customerId } = Route.useParams();
  const { provider } = useMonitoring();
  const [rangeKey, setRangeKey] = useState(DEFAULT_RANGE);

  const { data, isLoading, isError, error, refetch } = useMonitoringQuery(
    ["clinic-detail", customerId, rangeKey],
    ({ staleAfterMs }) => provider.getClinicDetail({ customerId, rangeKey, staleAfterMs }),
  );

  if (isError) {
    return (
      <div className="rounded-md border border-border bg-card">
        <ErrorState message={error?.message ?? "This clinic could not be loaded."} onRetry={refetch} />
      </div>
    );
  }

  if (!data) {
    return (
      <div className="space-y-3">
        <div className="rounded-md border border-border bg-card p-4">
          <LoadingSkeleton rows={3} />
        </div>
      </div>
    );
  }

  const status = isLoading ? "loading" : "ready";

  return (
    <div className="space-y-3">
      <PageHeader
        title={data.clinic.name}
        description={`${data.clinic.region} · ${data.clinic.plan} plan · tenant ${data.clinic.code}`}
        badges={
          <>
            <StatusBadge state={data.clinic.health} stale={data.telemetry.stale} />
            <SimulatedBadge compact />
            {data.telemetry.paused ? (
              <span className="rounded border border-border bg-muted px-1.5 py-0.5 text-[10.5px] font-medium text-muted-foreground">Simulation paused</span>
            ) : null}
            {data.telemetry.stale ? <StaleIndicator label="Telemetry delayed" /> : null}
          </>
        }
        meta={
          <>
            {formatDateTime(data.range.from)} – {formatDateTime(data.range.to)} {DISPLAY_TIME_ZONE} · {data.clinic.reasons.join(" · ")} · updated{" "}
            {formatClock(data.telemetry.lastTelemetryAt)} {DISPLAY_TIME_ZONE}
          </>
        }
        filters={
          <>
            <Link
              to="/clinics"
              className="inline-flex h-7 items-center gap-1.5 rounded border border-border px-2 text-[11px] font-medium text-foreground transition-colors hover:bg-accent"
            >
              <ArrowLeft className="h-3 w-3" aria-hidden="true" />
              All clinics
            </Link>
            <TimeRangeSelector value={rangeKey} onChange={setRangeKey} />
          </>
        }
      />

      <KpiGrid kpis={data.kpis} />

      <div className="grid gap-2.5 xl:grid-cols-2">
        <ClinicSyncCard detail={data} status={status} />
        <ClinicOutboxCard detail={data} status={status} />
      </div>

      <div className="grid gap-2.5 xl:grid-cols-2">
        <ClinicServiceCard detail={data} now={data.generatedAt} status={status} />
        <ClinicSecurityCard detail={data} status={status} />
      </div>

      <div className="grid gap-2.5 xl:grid-cols-2">
        <ClinicDevicesCard detail={data} status={status} />
        <ClinicEventsCard detail={data} status={status} />
      </div>
    </div>
  );
}