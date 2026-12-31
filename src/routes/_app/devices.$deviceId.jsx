import { useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { useMonitoring } from "@/context/MonitoringProvider";
import { useMonitoringQuery } from "@/hooks/useMonitoringQuery";
import { PageHeader } from "@/components/layout/PageHeader";
import { KpiGrid } from "@/components/overview/KpiGrid";
import { ErrorState, LoadingSkeleton, SimulatedBadge, StaleIndicator } from "@/components/monitoring/StateBlocks";
import { StatusBadge } from "@/components/monitoring/StatusBadge";
import { SeverityBadge } from "@/components/monitoring/SeverityBadge";
import { InvestigationLinks } from "@/components/investigation/InvestigationLinks";
import { MIGRATION_STATUS_LABEL } from "@/lib/monitoring/contracts";
import { formatAge, formatDateTime, formatNumber, formatPercent } from "@/lib/format";
import { ratePercent } from "@/lib/monitoring/api-metrics";

export const Route = createFileRoute("/_app/devices/$deviceId")({
  component: DeviceDetailPage,
  head: () => ({ meta: [{ title: "Device · Dentrooper 360" }] }),
});

function Section({ title, description, children }) {
  return (
    <section className="rounded-md border border-border bg-card">
      <header className="border-b border-border px-4 py-2.5">
        <h2 className="text-[12.5px] font-semibold tracking-tight text-foreground">{title}</h2>
        {description ? <p className="mt-0.5 text-[11px] text-muted-foreground">{description}</p> : null}
      </header>
      <div className="px-4 py-3">{children}</div>
    </section>
  );
}

function Row({ label, children }) {
  return (
    <div className="flex items-start justify-between gap-4 border-b border-border/60 py-1.5 last:border-0">
      <span className="text-[11.5px] text-muted-foreground">{label}</span>
      <span className="min-w-0 break-words text-right text-[11.5px] text-foreground">{children ?? "—"}</span>
    </div>
  );
}

function DeviceDetailPage() {
  const { provider } = useMonitoring();
  const { deviceId } = Route.useParams();
  const [rangeKey] = useState("24h");

  const { data, isLoading, isError, error, refetch } = useMonitoringQuery(["device-detail", deviceId, rangeKey], () =>
    provider.getDeviceDetail({ deviceId, rangeKey }),
  );

  const kpis = useMemo(() => {
    if (!data) return [];
    return [
      { id: "pairings", label: "Clinic memberships", value: data.clinics.length, display: formatNumber(data.clinics.length), context: data.clinics.map((clinic) => clinic.name).join(", "), tooltip: "One pairing record per clinic membership. A device can hold several." },
      { id: "sessions", label: "Valid sessions", value: data.sessions.count, display: formatNumber(data.sessions.count), context: data.sessions.valid ? "Session active" : "No active session", state: data.sessions.count > 0 ? "healthy" : "unknown", tooltip: "Devices holding a valid session right now." },
      { id: "errors", label: "Runtime errors", value: data.errors.length, display: formatNumber(data.errors.length), context: "In selected window", state: data.errors.length > 10 ? "degraded" : "healthy", tooltip: "Sanitized runtime errors attributed to this device." },
      {
        id: "sync",
        label: "Sync freshness",
        value: data.lastSyncAt ? data.lastSyncAt : null,
        display: data.lastSyncAt ? formatAge(Date.now() - data.lastSyncAt) : "Never",
        context: `${data.syncHistory.length} recent runs`,
        state: data.lastSyncAt ? "healthy" : "unknown",
        tooltip: "Last successful synchronization observed for this device's clinics.",
      },
      { id: "db", label: "Local database", value: data.localDb?.sizeMb ?? 0, display: `${formatNumber(data.localDb?.sizeMb ?? 0)} MB`, context: MIGRATION_STATUS_LABEL[data.localDb?.migrationStatus] ?? "—", tooltip: "SQLite size and migration state reported by the application." },
      { id: "app", label: "Application", value: data.appVersion, display: data.appVersion, context: data.device.osVersion, tooltip: "Application and operating system version reported by the device." },
    ];
  }, [data]);

  if (isError) {
    return (
      <div className="rounded-md border border-border bg-card">
        <ErrorState message={error?.message ?? "This device could not be loaded."} onRetry={refetch} />
      </div>
    );
  }

  if (!data) {
    return (
      <div className="space-y-3">
        <div className="rounded-md border border-border bg-card p-4">
          <LoadingSkeleton rows={2} />
        </div>
        <div className="rounded-md border border-border bg-card p-4">
          <LoadingSkeleton rows={6} />
        </div>
      </div>
    );
  }

  const device = data.device;

  return (
    <div className="space-y-3">
      <Link to="/devices" className="inline-flex items-center gap-1 text-[11.5px] text-muted-foreground transition-colors hover:text-foreground">
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
        All devices
      </Link>

      <PageHeader
        title={device.name}
        description={`${device.platform === "ios" ? "iOS" : "Android"} · ${device.model} · paired ${formatDateTime(device.pairedAt)}`}
        badges={
          <>
            <StatusBadge state={data.health.state} />
            <SimulatedBadge compact />
            {data.health.reporting === "delayed" ? <StaleIndicator label="Telemetry delayed" /> : null}
          </>
        }
        meta={<>{device.id} · {formatNumber(data.clinics.length)} clinic memberships · monitoring is read-only</>}
      />

      <KpiGrid kpis={kpis} />

      <div className="grid gap-2.5 xl:grid-cols-2">
        <Section title="Device overview" description="Identity, versions and pairing">
          <Row label="Pairing record">{device.id}</Row>
          <Row label="Application version">{device.appVersion}</Row>
          <Row label="Operating system">{device.osVersion}</Row>
          <Row label="Device model">{device.model}</Row>
          <Row label="Paired">{formatDateTime(device.pairedAt)}</Row>
          <Row label="Last telemetry">{device.lastTelemetryAt ? formatDateTime(device.lastTelemetryAt) : "Never"}</Row>
          <Row label="Last synchronization">{data.lastSyncAt ? formatDateTime(data.lastSyncAt) : "Never"}</Row>
          <Row label="Reporting">{data.health.reporting}</Row>
          {data.health.reasons.map((reason) => (
            <Row key={reason} label="Note">
              {reason}
            </Row>
          ))}
        </Section>

        <Section title="Clinic associations" description="Memberships, not physical devices">
          <ul className="space-y-1.5">
            {data.clinics.map((clinic) => (
              <li key={clinic.id} className="rounded border border-border px-2 py-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11.5px] text-foreground">{clinic.name}</span>
                  <span className="rounded border border-border bg-muted/60 px-1 py-0.5 text-[10px] text-muted-foreground">{clinic.primary ? "Primary" : "Additional"}</span>
                </div>
                <div className="mt-0.5 text-[10.5px] text-muted-foreground">
                  {clinic.code} · {clinic.region} · {clinic.serviceHostname ?? "no service"}
                </div>
              </li>
            ))}
          </ul>
        </Section>

        <Section title="Sessions and security" description="Session state and recent authentication">
          <Row label="Valid sessions">{data.sessions.count}</Row>
          <Row label="Locked">{data.sessions.locked ? "Yes" : "No"}</Row>
          <Row label="Locked until">{data.sessions.lockedUntil ? formatDateTime(data.sessions.lockedUntil) : "—"}</Row>
          <Row label="Session identifier">{data.sessions.sessionId ?? "—"}</Row>
          <Row label="Audit records">{formatNumber(data.authRecords.length)}</Row>
          <div className="mt-2 space-y-1">
            {data.authRecords.slice(0, 6).map((record) => (
              <div key={record.id} className="flex items-center justify-between gap-2 text-[11px]">
                <span className="truncate text-foreground">{record.eventType}</span>
                <span className={record.succeeded ? "text-success" : "text-danger"}>{record.succeeded ? "Succeeded" : record.failureReason}</span>
              </div>
            ))}
          </div>
        </Section>

        <Section title="Local database" description="SQLite state reported by the application">
          <Row label="Initialized">{data.localDb?.initialized ? "Yes" : "No"}</Row>
          <Row label="Size">{formatNumber(data.localDb?.sizeMb ?? 0)} MB</Row>
          <Row label="Schema version">{data.localDb?.schemaVersion ?? "—"}</Row>
          <Row label="Migration">{MIGRATION_STATUS_LABEL[data.localDb?.migrationStatus] ?? "—"}</Row>
          <Row label="Query P50">{formatNumber(data.localDb?.queryP50Ms ?? 0)} ms</Row>
          <Row label="Failed operations">{formatNumber(data.localDb?.failures ?? 0)}</Row>
          <Row label="Pending local changes">{formatNumber(data.localDb?.pendingChanges ?? 0)}</Row>
          <Row label="No record browsing">Local records are never exposed by this console.</Row>
        </Section>

        <Section title="Network" description="Connection type and recent samples">
          <Row label="Connection">{device.network?.type ?? "—"}</Row>
          <Row label="Online">{device.network?.online ? "Yes" : "Offline (supported)"}</Row>
          <Row label="Changes (24h)">{formatNumber(device.network?.changes24h ?? 0)}</Row>
          <Row label="Samples">{formatNumber(data.network.length)}</Row>
          <Row label="Success rate">
            {formatPercent(
              ratePercent(data.network.filter((sample) => sample.outcome === "success").length, data.network.length) ?? 0,
              1,
            )}
          </Row>
        </Section>

        <Section title="Synchronization history" description="Runs for this device's clinics">
          {data.syncHistory.length === 0 ? (
            <p className="text-[11.5px] text-muted-foreground">No synchronization runs observed.</p>
          ) : (
            <ul className="space-y-1">
              {data.syncHistory.slice(0, 8).map((execution) => (
                <li key={execution.id} className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="truncate font-mono text-[10.5px] text-muted-foreground">{execution.syncRunId}</span>
                  <span className={execution.status === "failed" ? "text-danger" : execution.status === "partial" ? "text-warning" : "text-success"}>{execution.status}</span>
                </li>
              ))}
            </ul>
          )}
        </Section>
      </div>

      <Section title="Runtime errors" description="Sanitized errors attributed to this device">
        {data.errors.length === 0 ? (
          <p className="text-[11.5px] text-muted-foreground">No runtime errors reported by this device.</p>
        ) : (
          <ul className="space-y-1.5">
            {data.errors.slice(0, 10).map((error) => (
              <li key={error.id} className="rounded border border-border px-2 py-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5">
                    <SeverityBadge severity={error.severity} />
                    <span className="font-mono text-[10px] text-muted-foreground">{error.fingerprint}</span>
                  </span>
                  <span className="text-[10.5px] text-muted-foreground">{formatDateTime(error.occurredAt)}</span>
                </div>
                <p className="mt-1 text-[11px] text-foreground">{error.message}</p>
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section title="Recent system events" description="Events for this device's clinics">
        {data.events.length === 0 ? (
          <p className="text-[11.5px] text-muted-foreground">No recent events.</p>
        ) : (
          <ul className="space-y-1">
            {data.events.slice(0, 8).map((event) => (
              <li key={event.id} className="flex items-center justify-between gap-2 text-[11px]">
                <span className="truncate text-foreground">{event.message}</span>
                <span className="whitespace-nowrap text-[10.5px] text-muted-foreground">{event.eventType}</span>
              </li>
            ))}
          </ul>
        )}
      </Section>

      <InvestigationLinks
        links={[
          { label: "Mobile application", to: "/monitoring/mobile-application", search: { clinic: data.clinics[0]?.id } },
          { label: "Authentication", to: "/monitoring/auth-security", search: { clinic: data.clinics[0]?.id } },
          { label: "System logs", to: "/monitoring/system-logs", search: { deviceId: device.id } },
          data.clinics[0] ? { label: "Clinic dashboard", to: "/clinics/$customerId", params: { customerId: data.clinics[0].id } } : null,
        ].filter(Boolean)}
      />
    </div>
  );
}