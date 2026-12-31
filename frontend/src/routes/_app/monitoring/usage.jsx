import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMonitoring } from "@/context/MonitoringProvider";
import { useMonitoringQuery } from "@/hooks/useMonitoringQuery";
import { PageHeader } from "@/components/layout/PageHeader";
import { FilterSelect } from "@/components/monitoring/FilterSelect";
import { ErrorState, LoadingSkeleton, SimulatedBadge, StaleIndicator } from "@/components/monitoring/StateBlocks";
import { KpiGrid } from "@/components/overview/KpiGrid";
import { UsageCharts } from "@/components/usage/UsageCharts";
import { UsageTables } from "@/components/usage/UsageTables";
import { DISPLAY_TIME_ZONE, formatClock, formatNumber } from "@/lib/format";

export const Route = createFileRoute("/_app/monitoring/usage")({
  validateSearch: (search) => ({ module: search.module ?? undefined }),
  component: UsagePage,
  head: () => ({ meta: [{ title: "Usage analytics · Dentrooper 360" }] }),
});

function UsagePage() {
  const { provider } = useMonitoring();
  const params = Route.useSearch();
  const [filters, setFilters] = useState({ module: params.module ?? null });

  const { data, isLoading, isError, error, refetch } = useMonitoringQuery(["usage", filters], ({ staleAfterMs }) =>
    provider.getUsage({ filters, staleAfterMs }),
  );

  if (isError) {
    return (
      <div className="rounded-md border border-border bg-card">
        <ErrorState message={error?.message ?? "Usage analytics could not be loaded."} onRetry={refetch} />
      </div>
    );
  }

  if (!data) {
    return (
      <div className="space-y-3">
        <div className="rounded-md border border-border bg-card p-4">
          <LoadingSkeleton rows={2} />
        </div>
        <div className="grid grid-cols-2 gap-2.5 md:grid-cols-3 xl:grid-cols-6">
          {Array.from({ length: 6 }).map((_, index) => (
            <div key={index} className="rounded-md border border-border bg-card p-3.5">
              <LoadingSkeleton rows={2} />
            </div>
          ))}
        </div>
      </div>
    );
  }

  const status = isLoading ? "loading" : "ready";

  return (
    <div className="space-y-3">
      <PageHeader
        title="Usage analytics"
        description="Technical usage analytics over pseudonymous identifiers: how the application is used, and where engineering effort should go. Never individual clinic employees."
        badges={
          <>
            <SimulatedBadge compact />
            {data.telemetry.paused ? (
              <span className="rounded border border-border bg-muted px-1.5 py-0.5 text-[10.5px] font-medium text-muted-foreground">Simulation paused</span>
            ) : null}
            {data.telemetry.stale ? <StaleIndicator label="Telemetry delayed" /> : null}
          </>
        }
        meta={
          <>
            {data.range.label} · {formatNumber(data.summary.sessions)} sessions · {formatNumber(data.summary.launches)} launches · updated{" "}
            {formatClock(data.telemetry.lastTelemetryAt)} {DISPLAY_TIME_ZONE} · no keystrokes, screenshots, entered text or patient search terms are collected
          </>
        }
        filters={<FilterSelect label="Module" value={filters.module} onChange={(value) => setFilters({ module: value })} options={data.facets.modules} />}
      />

      <KpiGrid kpis={data.kpis} />

      <UsageCharts data={data} status={status} />

      <UsageTables data={data} status={status} />
    </div>
  );
}