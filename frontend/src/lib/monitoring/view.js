import { CHART_COLORS, HEALTH_COLORS } from "../chart-theme.js";
import { formatCompact, formatDecimal, formatNumber } from "../format.js";
import { COMPONENT, HEALTH, INCIDENT_STATUS, SEVERITY, SEVERITY_ORDER, getRange } from "./contracts.js";
import { THRESHOLDS, computeHealth, higherIsBetter, isStale, lowerIsBetter } from "./health.js";
import { seriesFor, sumSeries } from "./metrics.js";

/**
 * Presentation-ready view models built from a monitoring snapshot.
 *
 * Pure functions: same snapshot + same options always produce the same numbers,
 * which is what keeps charts, KPI counters and activity tables consistent.
 */

function deltaTone(delta, tolerance = 0.02, lowerIsBetterValue = false) {
  if (Math.abs(delta) < tolerance) return "neutral";
  const improving = lowerIsBetterValue ? delta < 0 : delta > 0;
  return improving ? "positive" : "negative";
}

function deltaDisplay(delta, unit = "pts", digits = 2) {
  return `${delta >= 0 ? "+" : "−"}${formatDecimal(Math.abs(delta), digits)} ${unit}`;
}

export function buildOverview(snapshot, options = {}) {
  const { rangeKey = "24h", customerId = null, staleAfterMs = 180_000, realNow = Date.now() } = options;

  const range = getRange(rangeKey);
  const now = snapshot.clock;
  const span = range.minutes * 60_000;
  const from = now - span;
  const to = now;
  const bucketMinutes = range.bucketMinutes;
  const seed = snapshot.seed ?? 20260101;
  const scenarioKey = snapshot.scenarioKey ?? null;
  const scope = { seed, customerId, scenarioKey };

  const metric = (key) => seriesFor(key, { from, to, bucketMinutes, ...scope });
  const total = (key) => sumSeries(metric(key));
  const previousTotal = (key) => sumSeries(seriesFor(key, { from: from - span, to: from, bucketMinutes, ...scope }));

  const requestsSeries = metric("api.requests");
  const errorsSeries = metric("api.errors");
  const p50 = metric("api.latency.p50");
  const p95 = metric("api.latency.p95");
  const p99 = metric("api.latency.p99");
  const syncSuccessSeries = metric("sync.success");
  const syncFailedSeries = metric("sync.failed");
  const syncRecordsSeries = metric("sync.records");
  const authSuccessSeries = metric("auth.success");
  const authFailureSeries = metric("auth.failure");

  const apiRequests = requestsSeries.map((point, index) => ({
    t: point.t,
    requests: Math.round(point.value),
    errors: Math.round(errorsSeries[index]?.value ?? 0),
  }));
  const apiLatency = p50.map((point, index) => ({
    t: point.t,
    p50: Math.round(point.value),
    p95: Math.round(p95[index]?.value ?? 0),
    p99: Math.round(p99[index]?.value ?? 0),
  }));
  const syncTrend = syncSuccessSeries.map((point, index) => ({
    t: point.t,
    success: Math.round(point.value),
    failed: Math.round(syncFailedSeries[index]?.value ?? 0),
  }));
  const syncVolume = syncRecordsSeries.map((point) => ({ t: point.t, records: Math.round(point.value) }));
  const authActivity = authSuccessSeries.map((point, index) => ({
    t: point.t,
    success: Math.round(point.value),
    failure: Math.round(authFailureSeries[index]?.value ?? 0),
  }));

  const requests = sumSeries(requestsSeries);
  const errors = sumSeries(errorsSeries);
  const previousRequests = previousTotal("api.requests");
  const previousErrors = previousTotal("api.errors");

  const availability = requests > 0 ? Math.max(0, Math.min(100, 100 * (1 - errors / requests))) : 0;
  const previousAvailability = previousRequests > 0 ? Math.max(0, Math.min(100, 100 * (1 - previousErrors / previousRequests))) : 0;
  const errorRate = requests > 0 ? (errors / requests) * 100 : 0;
  const previousErrorRate = previousRequests > 0 ? (previousErrors / previousRequests) * 100 : 0;

  const syncSuccessTotal = sumSeries(syncSuccessSeries);
  const syncFailedTotal = sumSeries(syncFailedSeries);
  const syncRuns = syncSuccessTotal + syncFailedTotal;
  const syncRate = syncRuns > 0 ? (syncSuccessTotal / syncRuns) * 100 : 0;
  const previousSuccess = previousTotal("sync.success");
  const previousFailed = previousTotal("sync.failed");
  const previousRuns = previousSuccess + previousFailed;
  const previousSyncRate = previousRuns > 0 ? (previousSuccess / previousRuns) * 100 : 0;

  const scopedServices = customerId ? snapshot.services.filter((service) => service.customerId === customerId) : snapshot.services;
  const pendingRecords = customerId
    ? snapshot.outbox.find((entry) => entry.customerId === customerId)?.pending ?? 0
    : snapshot.outbox.reduce((sum, entry) => sum + entry.pending, 0);

  const health = computeHealth({
    now,
    seed,
    customerId,
    scenarioKey,
    lastTelemetryAt: snapshot.lastTickAt,
    staleNow: realNow,
    staleAfterMs,
    services: snapshot.services,
    pendingRecords,
  });

  const clinics = snapshot.customers
    .filter((customer) => !customerId || customer.id === customerId)
    .map((customer) => {
      const clinicPending = snapshot.outbox.find((entry) => entry.customerId === customer.id)?.pending ?? 0;
      const clinicHealth = computeHealth({
        now,
        seed,
        customerId: customer.id,
        scenarioKey,
        lastTelemetryAt: snapshot.lastTickAt,
        staleNow: realNow,
        staleAfterMs,
        services: snapshot.services,
        pendingRecords: clinicPending,
      });
      return {
        id: customer.id,
        name: customer.name,
        region: customer.region,
        plan: customer.plan,
        health: clinicHealth.overall,
        devices: snapshot.devices.filter((device) => device.customerId === customer.id).length,
        pendingSync: clinicPending,
        lastSeenAt: customer.lastSeenAt,
        href: "/clinics",
      };
    });

  const scopedDevices = customerId ? snapshot.devices.filter((device) => device.customerId === customerId) : snapshot.devices;
  const validSessions = scopedDevices.filter((device) => device.sessionValid).length;
  const healthyClinics = clinics.filter((clinic) => clinic.health === HEALTH.HEALTHY).length;
  const degradedClinics = clinics.length - healthyClinics;

  const incidents = snapshot.incidents
    .filter((incident) => !customerId || !incident.customerId || incident.customerId === customerId)
    .sort((a, b) => {
      if (a.status !== b.status) return a.status === INCIDENT_STATUS.OPEN ? -1 : 1;
      return b.startedAt - a.startedAt;
    });
  const openIncidents = incidents.filter((incident) => incident.status === INCIDENT_STATUS.OPEN);

  const availabilityState = higherIsBetter(availability, THRESHOLDS.apiAvailabilityPct);
  const errorRateState = lowerIsBetter(errorRate, THRESHOLDS.apiErrorRatePct);
  const syncState = higherIsBetter(syncRate, THRESHOLDS.syncSuccessPct);
  const backlogState = lowerIsBetter(pendingRecords, THRESHOLDS.syncBacklogRecords);

  const crashedSessions = new Set((snapshot.crashReports ?? []).filter((report) => report.occurredAt >= now - 86_400_000).map((report) => report.sessionId)).size;
  const dailySessions = snapshot.usage?.days?.length ? snapshot.usage.days[snapshot.usage.days.length - 1].sessions : 0;
  const crashFreeSessions = dailySessions > 0 ? 100 - (crashedSessions / dailySessions) * 100 : null;

  const kpis = [
    {
      id: "clinics_total",
      label: "Monitored clinics",
      value: clinics.length,
      display: formatNumber(clinics.length),
      context: `${scopedServices.length} service instances`,
      tooltip: "Distinct customer tenants reporting telemetry in the selected scope.",
      href: "/clinics",
    },
    {
      id: "clinics_healthy",
      label: "Healthy clinics",
      value: healthyClinics,
      display: formatNumber(healthyClinics),
      state: healthyClinics === clinics.length ? HEALTH.HEALTHY : HEALTH.DEGRADED,
      context: `${formatNumber(clinics.length)} total`,
      tooltip: "Clinics whose every monitored component is inside its healthy thresholds.",
      href: "/clinics",
    },
    {
      id: "clinics_degraded",
      label: "Degraded clinics",
      value: degradedClinics,
      display: formatNumber(degradedClinics),
      state: degradedClinics === 0 ? HEALTH.HEALTHY : HEALTH.DEGRADED,
      context: "degraded, unhealthy or unreachable",
      tooltip: "Clinics with at least one degraded, unhealthy, unreachable or unknown component.",
      href: "/clinics",
    },
    {
      id: "devices",
      label: "Registered devices",
      value: scopedDevices.length,
      display: formatNumber(scopedDevices.length),
      context: `${formatNumber(scopedDevices.filter((device) => device.platform === "ios").length)} iOS · ${formatNumber(
        scopedDevices.filter((device) => device.platform === "android").length,
      )} Android`,
      tooltip: "Mobile installations registered to a clinic, across iOS and Android.",
      href: "/monitoring/mobile-application",
    },
    {
      id: "sessions",
      label: "Valid sessions",
      value: validSessions,
      display: formatNumber(validSessions),
      context: `${formatDecimal(scopedDevices.length ? (validSessions / scopedDevices.length) * 100 : 0, 1)}% of devices`,
      tooltip: "Devices holding a provider session that has not expired or been revoked.",
      href: "/monitoring/auth-security",
    },
    {
      id: "api_availability",
      label: "API availability",
      value: Number(availability.toFixed(2)),
      display: formatDecimal(availability, 2),
      unit: "%",
      state: availabilityState,
      delta: { display: deltaDisplay(availability - previousAvailability), tone: deltaTone(availability - previousAvailability) },
      context: "vs previous window",
      tooltip: "Share of API requests answered without a server error, over the selected range.",
      href: "/monitoring/backend-api",
    },
    {
      id: "api_error_rate",
      label: "API error rate",
      value: Number(errorRate.toFixed(2)),
      display: formatDecimal(errorRate, 2),
      unit: "%",
      state: errorRateState,
      delta: { display: deltaDisplay(errorRate - previousErrorRate), tone: deltaTone(errorRate - previousErrorRate, 0.02, true) },
      context: `${formatCompact(errors)} server errors`,
      tooltip: "Server errors divided by total requests. Lower is better.",
      href: "/monitoring/backend-api",
    },
    {
      id: "sync_success",
      label: "Sync success rate",
      value: Number(syncRate.toFixed(1)),
      display: formatDecimal(syncRate, 1),
      unit: "%",
      state: syncState,
      delta: { display: deltaDisplay(syncRate - previousSyncRate, "pts", 1), tone: deltaTone(syncRate - previousSyncRate, 0.05) },
      context: `${formatCompact(syncRuns)} executions`,
      tooltip: "Successful synchronization executions divided by all executions in range.",
      href: "/monitoring/synchronization",
    },
    {
      id: "sync_pending",
      label: "Pending sync records",
      value: pendingRecords,
      display: formatNumber(pendingRecords),
      state: backlogState,
      context: "waiting in outbox queues",
      tooltip: "Records waiting in customer outbox queues for upload or download.",
      href: "/monitoring/outbox-queues",
    },
    {
      id: "incidents",
      label: "Detected incidents",
      value: openIncidents.length,
      display: formatNumber(openIncidents.length),
      state: openIncidents.length === 0 ? HEALTH.HEALTHY : openIncidents.some((incident) => incident.severity === SEVERITY.CRITICAL) ? HEALTH.UNHEALTHY : HEALTH.DEGRADED,
      context: `${formatNumber(incidents.length - openIncidents.length)} resolved in range`,
      tooltip: "Incidents detected automatically from telemetry thresholds and not yet resolved.",
      href: "/incidents",
    },
    {
      id: "api_server_errors",
      label: "API server errors",
      value: Math.round(total("api.server_errors")),
      display: `${Math.round((total("api.server_errors") / Math.max(1, total("api.requests"))) * 10_000) / 100}%`,
      context: `${formatNumber(Math.round(total("api.server_errors")))} 5xx responses`,
      state:
        total("api.server_errors") / Math.max(1, total("api.requests")) > 0.04
          ? HEALTH.UNHEALTHY
          : total("api.server_errors") / Math.max(1, total("api.requests")) > 0.01
            ? HEALTH.DEGRADED
            : HEALTH.HEALTHY,
      tooltip: "5xx responses divided by all requests. Only 5xx counts as a backend failure; 4xx is classified separately.",
      href: "/monitoring/backend-api",
    },
    {
      id: "mobile_errors",
      label: "Mobile runtime errors",
      value: Math.round(total("mobile.errors")),
      display: formatNumber(Math.round(total("mobile.errors"))),
      context: `${formatNumber(snapshot.mobileErrors.length)} sanitized samples retained`,
      state: total("mobile.errors") > 60 ? HEALTH.DEGRADED : HEALTH.HEALTHY,
      tooltip: "Sanitized runtime errors and unhandled rejections grouped by fingerprint in the mobile module.",
      href: "/monitoring/mobile-application",
    },
    {
      id: "crash_free_sessions",
      label: "Crash-free sessions",
      value: crashFreeSessions,
      display: crashFreeSessions === null ? "No sessions" : `${Math.round(crashFreeSessions * 100) / 100}%`,
      context: `${formatNumber(crashedSessions)} sessions with a native crash`,
      state: crashFreeSessions === null ? HEALTH.UNKNOWN : crashFreeSessions < 98 ? HEALTH.UNHEALTHY : crashFreeSessions < 99.5 ? HEALTH.DEGRADED : HEALTH.HEALTHY,
      tooltip: "Sessions without a native crash over the last 24 hours, divided by all recorded sessions.",
      href: "/monitoring/crashes",
    },
    {
      id: "regressions",
      label: "Detected regressions",
      value: (snapshot.regressions ?? []).filter((regression) => regression.state === "detected").length,
      display: formatNumber((snapshot.regressions ?? []).filter((regression) => regression.state === "detected").length),
      context: `${formatNumber((snapshot.regressions ?? []).filter((regression) => regression.state === "insufficient_samples").length)} awaiting samples`,
      state: (snapshot.regressions ?? []).some((regression) => regression.state === "detected") ? HEALTH.DEGRADED : HEALTH.HEALTHY,
      tooltip: "Threshold shifts above the minimum sample size. Correlation is not presented as causation.",
      href: "/monitoring/releases",
    },
    {
      id: "telemetry_pipeline",
      label: "Telemetry pipeline",
      value: snapshot.telemetryHealth?.state === "healthy" ? 1 : 0,
      display: snapshot.telemetryHealth?.state === "unavailable" ? "Unavailable" : snapshot.telemetryHealth?.state === "degraded" ? "Degraded" : "Healthy",
      context: `${formatNumber(snapshot.telemetryHealth?.sources?.length ?? 0)} sources`,
      state: snapshot.telemetryHealth?.state === "unavailable" ? HEALTH.UNREACHABLE : snapshot.telemetryHealth?.state === "degraded" ? HEALTH.DEGRADED : HEALTH.HEALTHY,
      tooltip: "Health of the monitoring pipeline itself, kept separate from the components it observes.",
      href: "/monitoring/telemetry-health",
    },
    {
      id: "devices_reporting",
      label: "Devices reporting",
      value: snapshot.devices.filter((device) => device.lastTelemetryAt && now - device.lastTelemetryAt <= 15 * 60_000).length,
      display: formatNumber(snapshot.devices.filter((device) => device.lastTelemetryAt && now - device.lastTelemetryAt <= 15 * 60_000).length),
      context: `${formatNumber(snapshot.devices.length)} registered`,
      tooltip: "Devices that reported telemetry inside the reporting window. Registered, reporting and active devices are different counts.",
      href: "/devices",
    },
    {
      id: "licensing_ineligible",
      label: "Clinics not eligible",
      value: snapshot.services.filter((service) => service.licenseStatus === "invalid").length,
      display: formatNumber(snapshot.services.filter((service) => service.licenseStatus === "invalid").length),
      context: "Licensing validation failed",
      state: snapshot.services.some((service) => service.licenseStatus === "invalid") ? HEALTH.UNHEALTHY : HEALTH.HEALTHY,
      tooltip: "Clinics whose Windows service reported an ineligible licensing state.",
      href: "/licensing",
    },
  ];

  const errorDistribution = [
    { key: COMPONENT.BACKEND_API, label: "Backend API", count: Math.round(sumSeries(errorsSeries)), color: CHART_COLORS.blue },
    { key: COMPONENT.AUTH_SERVICE, label: "Authentication", count: Math.round(sumSeries(authFailureSeries)), color: CHART_COLORS.cyan },
    { key: COMPONENT.REMOTE_DATABASE, label: "Remote database", count: Math.round(total("db.errors")), color: CHART_COLORS.amber },
    { key: COMPONENT.SYNC_ENGINE, label: "Sync engine", count: Math.round(syncFailedTotal), color: CHART_COLORS.violet },
    { key: COMPONENT.WINDOWS_SERVICE, label: "Windows services", count: Math.round(total("service.failures")), color: CHART_COLORS.red },
  ];

  const serviceHealth = [
    HEALTH.HEALTHY,
    HEALTH.DEGRADED,
    HEALTH.UNHEALTHY,
    HEALTH.UNREACHABLE,
    HEALTH.UNKNOWN,
  ].map((state) => ({
    key: state,
    label: state.charAt(0).toUpperCase() + state.slice(1),
    count: scopedServices.filter((service) => service.state === state).length,
    color: HEALTH_COLORS[state],
  }));

  const inRange = (item) => (!customerId || item.customerId === customerId) && item.timestamp >= from;

  const errorsInRange = snapshot.events.filter((event) => inRange(event) && SEVERITY_ORDER[event.severity] >= SEVERITY_ORDER[SEVERITY.ERROR]);
  const systemEvents = snapshot.events.filter(
    (event) =>
      inRange(event) &&
      (event.eventType.startsWith("service.") || event.eventType.startsWith("outbox.") || event.eventType.startsWith("incident.")),
  );
  const syncFailures = snapshot.syncExecutions.filter(
    (execution) => (!customerId || execution.customerId === customerId) && execution.status !== "success" && execution.startedAt >= from,
  );
  const securityEvents = snapshot.authEvents.filter(
    (record) => record.occurredAt >= from && record.occurredAt <= to && (!customerId || record.customerId === customerId),
  );
  const unreachableServices = scopedServices.filter(
    (service) => service.state === HEALTH.UNREACHABLE || service.state === HEALTH.UNHEALTHY,
  );

  return {
    generatedAt: now,
    simulated: snapshot.simulated,
    range: { key: range.key, label: range.label, from, to, bucketMinutes },
    scope: { customerId, customerName: customerId ? snapshot.customers.find((customer) => customer.id === customerId)?.name ?? null : null },
    telemetry: {
      lastTelemetryAt: snapshot.lastTickAt,
      ageMs: Math.max(0, realNow - snapshot.lastTickAt),
      stale: isStale(snapshot.lastTickAt, realNow, staleAfterMs),
      paused: snapshot.paused,
      scenarioKey,
    },
    health: { overall: health.overall, components: health.components },
    kpis,
    charts: { apiRequests, apiLatency, syncTrend, syncVolume, authActivity, errorDistribution, serviceHealth },
    unavailable: { databases: scenarioKey === "database_unreachable" },
    activity: {
      errors: errorsInRange.slice(0, 80),
      security: securityEvents.slice(0, 80),
      syncFailures: syncFailures.slice(0, 80),
      unreachableServices,
      systemEvents: systemEvents.slice(0, 60),
      liveEvents: snapshot.events.filter((event) => !customerId || event.customerId === customerId).slice(0, 120),
    },
    incidents,
    clinics,
    services: scopedServices,
  };
}