import { Link } from "@tanstack/react-router";
import { DetailPanel, DetailRow, DetailSection } from "@/components/monitoring/DetailPanel";
import { StatusBadge } from "@/components/monitoring/StatusBadge";
import { TimeSeriesChart } from "@/components/monitoring/TimeSeriesChart";
import { SeverityDot } from "@/components/monitoring/SeverityBadge";
import { SyncStatusBadge } from "@/components/sync/SyncStatusBadge";
import { CHART_COLORS } from "@/lib/chart-theme";
import { LICENSE_STATUS_LABEL } from "@/lib/monitoring/contracts";
import { formatAge, formatClock, formatDateTime, formatDuration, formatNumber, formatPercent } from "@/lib/format";
import { cn } from "@/lib/utils";

function Rows({ entries }) {
  return (
    <dl>
      {entries.map(([label, value, mono]) => (
        <DetailRow key={label} label={label} mono={mono}>
          {value}
        </DetailRow>
      ))}
    </dl>
  );
}

function ResourceBar({ label, value, max, suffix = "%" }) {
  const ratio = Math.max(0, Math.min(1, value / max));
  const tone = ratio > 0.88 ? "bg-danger" : ratio > 0.7 ? "bg-warning" : "bg-success";
  return (
    <div className="mb-2 last:mb-0">
      <div className="mb-1 flex items-center justify-between text-[11px]">
        <span className="text-muted-foreground">{label}</span>
        <span className="tnum text-foreground">
          {formatNumber(value)}
          {suffix}
        </span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-muted">
        <div className={cn("h-full rounded-full", tone)} style={{ width: `${ratio * 100}%` }} />
      </div>
    </div>
  );
}

/** Full installation drill-down. */
export function ServiceDetail({ detail, now, onClose }) {
  if (!detail) return null;
  const { service, clinics, executions, events, restarts, outages, metrics, license } = detail;
  const heartbeat = (service.heartbeatHistory ?? []).map((point) => ({ t: point.t, lagMs: point.lagMs }));

  return (
    <DetailPanel
      open
      onOpenChange={(open) => (open ? null : onClose())}
      title={service.hostname}
      description={`${service.name} · v${service.version} · ${service.clinicIds.length} clinic${service.clinicIds.length === 1 ? "" : "s"}`}
      badge={<StatusBadge state={service.state} stale={metrics.stale} />}
      className="sm:max-w-[520px]"
    >
      <DetailSection title="Instance">
        <Rows
          entries={[
            ["Instance ID", service.id, true],
            ["Display name", service.name],
            ["Hostname", service.hostname, true],
            ["Service version", service.version, true],
            ["Installed", service.installedAt ? formatDateTime(service.installedAt) : "—"],
            ["Uptime", formatDuration(service.uptimeMs)],
            ["Last restart", service.lastRestartAt ? formatAge(now - service.lastRestartAt) : "not reported"],
          ]}
        />
      </DetailSection>

      <DetailSection title="Health">
        <Rows
          entries={[
            ["State", service.state],
            ["Reason", service.reason ?? "—"],
            ["Last heartbeat", service.lastHeartbeatAt ? `${formatAge(now - service.lastHeartbeatAt)} (${formatClock(service.lastHeartbeatAt)} UTC)` : "never"],
            ["Current activity", service.currentActivity ?? "—"],
            ["Last successful sync", service.lastSyncAt ? formatAge(now - service.lastSyncAt) : "never"],
            ["Core connectivity", service.coreConnectivity ? "reachable" : "not reachable"],
            ["Backend API", service.apiConnectivity ? "reachable" : "not reachable"],
          ]}
        />
        {heartbeat.length > 1 ? (
          <div className="mt-3">
            <p className="mb-1 text-[10.5px] uppercase tracking-[0.06em] text-muted-foreground">Heartbeat timeline (simulated extension)</p>
            <TimeSeriesChart
              data={heartbeat}
              series={[{ key: "lagMs", label: "Heartbeat lag", color: CHART_COLORS.teal, type: "area" }]}
              height={110}
              valueFormatter={(value) => `${Math.round(value / 1000)}s`}
              yTickFormatter={(value) => `${Math.round(value / 1000)}s`}
              showLegend={false}
            />
          </div>
        ) : null}
      </DetailSection>

      <DetailSection title="License">
        <Rows
          entries={[
            ["Validation status", license.label ?? LICENSE_STATUS_LABEL[license.status] ?? license.status],
            ["Failure reason", license.failureReason ?? "—", true],
          ]}
        />
        <p className="mt-1 text-[10.5px] leading-relaxed text-muted-foreground">License validation is derived by the monitoring layer, not reported by the service.</p>
      </DetailSection>

      <DetailSection title={`Associated clinics (${clinics.length})`}>
        <ul className="space-y-1">
          {clinics.map((clinic) => (
            <li key={clinic.id}>
              <Link
                to="/clinics/$customerId"
                params={{ customerId: clinic.id }}
                className="flex items-center justify-between gap-2 rounded border border-border/60 px-2 py-1.5 transition-colors hover:bg-accent/50"
              >
                <span className="min-w-0">
                  <span className="block truncate text-[11.5px] text-foreground">{clinic.name}</span>
                  <span className="block truncate font-mono text-[10px] text-muted-foreground">
                    {clinic.code} · last sync {clinic.lastSyncAt ? formatAge(now - clinic.lastSyncAt) : "never"} · {formatNumber(clinic.pending)} pending
                  </span>
                </span>
                <span className={cn("shrink-0 text-[10.5px]", clinic.eligible ? "text-success" : "text-warning")}>{clinic.eligible ? "eligible" : "blocked"}</span>
              </Link>
            </li>
          ))}
        </ul>
      </DetailSection>

      <DetailSection title="Synchronization history">
        {executions.length === 0 ? (
          <p className="text-[11px] text-muted-foreground">No executions recorded for this instance in the buffer.</p>
        ) : (
          <ul className="space-y-1">
            {executions.slice(0, 8).map((execution) => (
              <li key={execution.id} className="flex items-center justify-between gap-2 rounded border border-border/60 px-2 py-1.5">
                <span className="min-w-0">
                  <span className="block truncate font-mono text-[10.5px] text-foreground">{execution.syncRunId ?? execution.id}</span>
                  <span className="block truncate text-[10px] text-muted-foreground">
                    {formatClock(execution.startedAt)} · {formatNumber(execution.recordCount)} records · {formatDuration(execution.durationMs)}
                  </span>
                </span>
                <SyncStatusBadge status={execution.status} />
              </li>
            ))}
          </ul>
        )}
        <p className="mt-2 text-[10.5px] text-muted-foreground">Failure rate in buffer: {formatPercent(metrics.failureRate, 1)}</p>
      </DetailSection>

      <DetailSection title="Resource utilization (simulated extension)">
        <ResourceBar label="CPU" value={service.resources.cpu} max={100} />
        <ResourceBar label="Memory" value={service.resources.memory} max={100} />
        <ResourceBar label="Disk free" value={service.resources.diskFreeGb} max={200} suffix=" GB" />
      </DetailSection>

      <DetailSection title="Restart and outage history">
        {restarts.length > 0 ? (
          <ul className="mb-2 space-y-1">
            {restarts.map((restart, index) => (
              <li key={index} className="flex items-center justify-between gap-2 text-[11px]">
                <span className="text-muted-foreground">{formatDateTime(restart.at)}</span>
                <span className="text-foreground">{restart.reason}</span>
              </li>
            ))}
          </ul>
        ) : null}
        {outages.length > 0 ? (
          <ul className="space-y-1">
            {outages.slice(0, 5).map((outage, index) => (
              <li key={index} className="flex items-center justify-between gap-2 text-[11px]">
                <span className="text-muted-foreground">{formatClock(outage.from)} → {outage.ongoing ? "ongoing" : formatClock(outage.to)}</span>
                <span className={cn(outage.ongoing ? "text-danger" : "text-foreground")}>{formatDuration(outage.durationMs)}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-[11px] text-muted-foreground">No heartbeat gaps recorded in the history window.</p>
        )}
        <p className="mt-1 text-[10.5px] leading-relaxed text-muted-foreground">
          Restart history and resource usage require new instrumentation. Heartbeat gaps are inferred from recorded heartbeats.
        </p>
      </DetailSection>

      <DetailSection title="Recent sanitized logs">
        {events.length === 0 ? (
          <p className="text-[11px] text-muted-foreground">No service events in the buffer.</p>
        ) : (
          <ul className="space-y-1">
            {events.slice(0, 10).map((event) => (
              <li key={event.id} className="flex items-start gap-2 border-b border-border/60 py-1 last:border-0">
                <SeverityDot severity={event.severity} className="mt-1.5" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[11px] text-foreground">{event.message}</span>
                  <span className="block truncate font-mono text-[10px] text-muted-foreground">
                    {formatClock(event.timestamp)} · {event.eventType}
                    {event.errorCode ? ` · ${event.errorCode}` : ""}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </DetailSection>

      <p className="text-[10.5px] leading-relaxed text-muted-foreground">
        Remote restart, stop, start and configuration controls are intentionally not provided in this phase.
      </p>
    </DetailPanel>
  );
}