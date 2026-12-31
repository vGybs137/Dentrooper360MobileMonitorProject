import { useEffect, useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { buildLiveEvents, relatedEvents } from "@/lib/monitoring/views/events";
import { useMonitoring } from "@/context/MonitoringProvider";
import { useSettings } from "@/lib/settings";
import { PageHeader } from "@/components/layout/PageHeader";
import { SimulatedBadge, StaleIndicator } from "@/components/monitoring/StateBlocks";
import { TablePagination } from "@/components/monitoring/TablePagination";
import { EventToolbar } from "@/components/events/EventToolbar";
import { EventFeed } from "@/components/events/EventFeed";
import { EventDetail } from "@/components/events/EventDetail";
import { CorrelationGroupsCard } from "@/components/events/CorrelationGroupsCard";
import { DISPLAY_TIME_ZONE, formatClock, formatNumber } from "@/lib/format";

export const Route = createFileRoute("/_app/monitoring/live-events")({
  validateSearch: (search) => ({ clinic: search.clinic ?? undefined }),
  component: LiveEventsPage,
  head: () => ({ meta: [{ title: "Live Events · Dentrooper 360" }] }),
});

const EMPTY_FILTERS = { severities: [], sources: [], eventType: null, search: "" };
const PAGE_SIZE = 50;

function LiveEventsPage() {
  const { snapshot } = useMonitoring();
  const { settings } = useSettings();
  const search = Route.useSearch();

  const [customerId, setCustomerId] = useState(search.clinic ?? null);
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [page, setPage] = useState(1);
  const [paused, setPaused] = useState(false);
  const [frozen, setFrozen] = useState(null);
  const [follow, setFollow] = useState(true);
  const [selected, setSelected] = useState(null);

  // Pausing freezes the *view*: the engine keeps ticking behind it.
  const viewSnapshot = paused && frozen ? frozen : snapshot;

  const data = useMemo(
    () =>
      buildLiveEvents(viewSnapshot, {
        filters: { ...filters, customerId },
        page,
        pageSize: PAGE_SIZE,
        staleAfterMs: settings.staleAfterSeconds * 1000,
      }),
    [viewSnapshot, filters, customerId, page, settings.staleAfterSeconds],
  );

  const related = useMemo(() => (selected ? relatedEvents(viewSnapshot, selected) : []), [selected, viewSnapshot]);

  useEffect(() => {
    if (follow && !paused) setPage(1);
  }, [viewSnapshot.version, follow, paused]);

  const togglePause = () => {
    if (paused) {
      setFrozen(null);
      setPaused(false);
    } else {
      setFrozen(snapshot);
      setPaused(true);
    }
  };

  const updateFilters = (patch) => {
    setFilters((current) => ({ ...current, ...patch }));
    setPage(1);
  };

  const changeClinic = (next) => {
    setCustomerId(next);
    setPage(1);
  };

  return (
    <div className="space-y-3">
      <PageHeader
        title="Live Events"
        description="Real-time stream from authentication, the backend API, the synchronization engine, Windows services, the mobile application and databases."
        badges={
          <>
            <SimulatedBadge compact />
            {paused ? (
              <span className="rounded border border-warning/40 bg-warning/10 px-1.5 py-0.5 text-[10.5px] font-medium text-warning">View paused</span>
            ) : null}
            {data.telemetry.paused ? (
              <span className="rounded border border-border bg-muted px-1.5 py-0.5 text-[10.5px] font-medium text-muted-foreground">Simulation paused</span>
            ) : null}
            {data.telemetry.stale ? <StaleIndicator label="Telemetry delayed" /> : null}
          </>
        }
        meta={
          <>
            {formatNumber(data.total)} matching of {formatNumber(data.buffer)} buffered events · {formatNumber(data.counts.critical)} critical ·{" "}
            {formatNumber(data.counts.errors)} errors · {formatNumber(data.counts.warnings)} warnings · updated{" "}
            {formatClock(data.telemetry.lastTelemetryAt)} {DISPLAY_TIME_ZONE}
          </>
        }
      />

      <EventToolbar
        data={data}
        filters={filters}
        onFilterChange={updateFilters}
        customerId={customerId}
        onCustomerChange={changeClinic}
        paused={paused}
        onTogglePause={togglePause}
        follow={follow}
        onToggleFollow={() => setFollow((current) => !current)}
      />

      <div className="grid gap-2.5 xl:grid-cols-[1.6fr_1fr]">
        <div className="space-y-2">
          <EventFeed data={data} clinics={data.clinicsForFilter} follow={follow && !paused} onSelect={setSelected} />
          <TablePagination
            page={data.events.page}
            pageCount={data.events.pageCount}
            pageSize={PAGE_SIZE}
            total={data.total}
            onPageChange={setPage}
          />
        </div>
        <CorrelationGroupsCard correlations={data.correlations} onSelect={setSelected} />
      </div>

      <EventDetail
        event={selected}
        related={related}
        clinics={data.clinicsForFilter}
        services={snapshot.services}
        onClose={() => setSelected(null)}
        onSelectRelated={(event) => setSelected(event)}
      />
    </div>
  );
}