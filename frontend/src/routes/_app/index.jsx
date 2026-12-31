import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { DEFAULT_RANGE } from "@/lib/monitoring/contracts";
import { useOverview } from "@/hooks/useOverview";
import { OverviewHeader } from "@/components/overview/OverviewHeader";
import { HealthStrip } from "@/components/overview/HealthStrip";
import { KpiGrid } from "@/components/overview/KpiGrid";
import { ApiTrafficSection } from "@/components/overview/ApiTrafficSection";
import { SyncSection } from "@/components/overview/SyncSection";
import { AuthSecuritySection } from "@/components/overview/AuthSecuritySection";
import { ServiceFleetSection } from "@/components/overview/ServiceFleetSection";
import { IncidentsCard } from "@/components/overview/IncidentsCard";
import { RecentErrorsTable } from "@/components/overview/RecentErrorsTable";
import { SecurityEventsTable } from "@/components/overview/SecurityEventsTable";
import { SyncFailuresTable } from "@/components/overview/SyncFailuresTable";
import { OperationsSection } from "@/components/overview/OperationsSection";
import { OverviewDetail } from "@/components/overview/OverviewDetail";
import { ErrorState, LoadingSkeleton } from "@/components/monitoring/StateBlocks";

export const Route = createFileRoute("/_app/")({
  component: OverviewPage,
  head: () => ({ meta: [{ title: "System overview · Dentrooper 360" }] }),
});

function OverviewPage() {
  const [rangeKey, setRangeKey] = useState(DEFAULT_RANGE);
  const [customerId, setCustomerId] = useState(null);
  const [detail, setDetail] = useState(null);
  const { data, isLoading, isError, error, refetch } = useOverview({ rangeKey, customerId });

  if (isError) {
    return (
      <div className="rounded-md border border-border bg-card">
        <ErrorState message={error?.message ?? "The monitoring overview could not be loaded."} onRetry={refetch} />
      </div>
    );
  }

  if (!data) {
    return (
      <div className="space-y-3">
        <div className="rounded-md border border-border bg-card p-4">
          <LoadingSkeleton rows={2} />
        </div>
        <div className="grid grid-cols-2 gap-2.5 md:grid-cols-3 xl:grid-cols-5">
          {Array.from({ length: 10 }).map((_, index) => (
            <div key={index} className="rounded-md border border-border bg-card p-3.5">
              <LoadingSkeleton rows={2} />
            </div>
          ))}
        </div>
      </div>
    );
  }

  const now = data.generatedAt;
  const status = isLoading ? "loading" : "ready";

  return (
    <div className="space-y-3">
      <OverviewHeader
        overview={data}
        rangeKey={rangeKey}
        onRangeChange={setRangeKey}
        customerId={customerId}
        onCustomerChange={setCustomerId}
        now={now}
      />

      <HealthStrip health={data.health} telemetryAgeMs={data.telemetry.ageMs} />
      <KpiGrid kpis={data.kpis} />

      <ApiTrafficSection charts={data.charts} range={data.range} status={status} />
      <SyncSection charts={data.charts} range={data.range} status={status} />
      <AuthSecuritySection charts={data.charts} range={data.range} status={status} />

      <div className="grid gap-2.5 xl:grid-cols-[1.55fr_1fr]">
        <IncidentsCard
          incidents={data.incidents}
          clinics={data.clinics}
          now={now}
          status={status}
          onSelect={(incident) => setDetail({ type: "incident", payload: incident })}
        />
        <ServiceFleetSection charts={data.charts} status={status} />
      </div>

      <RecentErrorsTable
        events={data.activity.errors}
        status={status}
        onSelect={(event) => setDetail({ type: "event", payload: event })}
      />

      <div className="grid gap-2.5 xl:grid-cols-2">
        <SecurityEventsTable
          events={data.activity.security}
          clinics={data.clinics}
          status={status}
          onSelect={(event) => setDetail({ type: "auth", payload: event })}
        />
        <SyncFailuresTable
          executions={data.activity.syncFailures}
          clinics={data.clinics}
          services={data.services ?? []}
          status={status}
          onSelect={(execution) => setDetail({ type: "sync", payload: execution })}
        />
      </div>

      <OperationsSection
        activity={data.activity}
        clinics={data.clinics}
        now={now}
        status={status}
        onSelectEvent={(event) => setDetail({ type: "event", payload: event })}
        onSelectService={(service) => setDetail({ type: "service", payload: service })}
      />

      <OverviewDetail detail={detail} clinics={data.clinics} services={data.services ?? []} now={now} onClose={() => setDetail(null)} />
    </div>
  );
}