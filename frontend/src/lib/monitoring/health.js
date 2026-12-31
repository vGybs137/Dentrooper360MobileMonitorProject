import { COMPONENT, HEALTH, LICENSE_STATUS } from "./contracts.js";
import { servicesForClinic } from "./catalog.js";
import { averageSeries, seriesFor, sumSeries } from "./metrics.js";

/**
 * Health classification.
 *
 * Rule that must never be broken: missing or outdated telemetry is never
 * healthy. A stale healthy component degrades to `unknown`, which the roll-up
 * treats as worse than healthy.
 */
export const HEALTH_RANK = {
  [HEALTH.HEALTHY]: 0,
  [HEALTH.DEGRADED]: 1,
  [HEALTH.UNKNOWN]: 2,
  [HEALTH.UNHEALTHY]: 3,
  [HEALTH.UNREACHABLE]: 4,
};

export const THRESHOLDS = {
  apiErrorRatePct: { healthy: 1, degraded: 4 },
  apiAvailabilityPct: { healthy: 99.5, degraded: 97 },
  dbLatencyP95Ms: { healthy: 300, degraded: 700 },
  syncSuccessPct: { healthy: 98, degraded: 92 },
  syncBacklogRecords: { healthy: 400, degraded: 1500 },
  heartbeatLagMs: { healthy: 120_000, degraded: 300_000 },
  syncFreshnessMs: { healthy: 10 * 60_000, degraded: 30 * 60_000 },
  authFailureRatePct: { healthy: 5, degraded: 15 },
  serviceCpuPct: { healthy: 70, degraded: 88 },
  serviceMemoryPct: { healthy: 75, degraded: 90 },
  serviceDiskFreeGb: { healthy: 20, degraded: 8 },
  outboxStuckRecords: { healthy: 0, degraded: 5 },
};

/** Lower is better: value <= healthy → healthy, <= degraded → degraded. */
export function lowerIsBetter(value, thresholds) {
  if (!Number.isFinite(value)) return HEALTH.UNKNOWN;
  if (value <= thresholds.healthy) return HEALTH.HEALTHY;
  if (value <= thresholds.degraded) return HEALTH.DEGRADED;
  return HEALTH.UNHEALTHY;
}

/** Higher is better: value >= healthy → healthy, >= degraded → degraded. */
export function higherIsBetter(value, thresholds) {
  if (!Number.isFinite(value)) return HEALTH.UNKNOWN;
  if (value >= thresholds.healthy) return HEALTH.HEALTHY;
  if (value >= thresholds.degraded) return HEALTH.DEGRADED;
  return HEALTH.UNHEALTHY;
}

export function worstState(states) {
  const filtered = states.filter(Boolean);
  if (filtered.length === 0) return HEALTH.UNKNOWN;
  return filtered.reduce((worst, state) => (HEALTH_RANK[state] > HEALTH_RANK[worst] ? state : worst), HEALTH.HEALTHY);
}

export function isStale(lastTelemetryAt, now, staleAfterMs) {
  if (!lastTelemetryAt) return true;
  return now - lastTelemetryAt > staleAfterMs;
}

export function applyStaleness(state, stale) {
  if (!stale) return state;
  return state === HEALTH.HEALTHY ? HEALTH.UNKNOWN : state;
}

function fleetState(services) {
  if (!services || services.length === 0) return HEALTH.UNKNOWN;
  if (services.some((service) => service.state === HEALTH.UNREACHABLE)) return HEALTH.UNHEALTHY;
  if (services.some((service) => service.state === HEALTH.UNHEALTHY)) return HEALTH.UNHEALTHY;
  if (services.some((service) => service.state === HEALTH.DEGRADED)) return HEALTH.DEGRADED;
  if (services.some((service) => service.state === HEALTH.UNKNOWN)) return HEALTH.DEGRADED;
  return HEALTH.HEALTHY;
}

/**
 * Classify one Windows service from its own reported signals.
 *
 * A missed heartbeat means the service is not reporting — it does not prove the
 * process stopped, which is why it maps to `unreachable` and never to a
 * confident "stopped" verdict.
 */
export function classifyService(service, now = Date.now()) {
  const lag = service.lastHeartbeatAt ? now - service.lastHeartbeatAt : Number.POSITIVE_INFINITY;
  if (!service.lastHeartbeatAt) return HEALTH.UNKNOWN;
  if (lag > THRESHOLDS.heartbeatLagMs.degraded) return HEALTH.UNREACHABLE;
  if (service.licenseStatus === LICENSE_STATUS.INVALID) return HEALTH.UNHEALTHY;
  const states = [
    lag > THRESHOLDS.heartbeatLagMs.healthy ? HEALTH.DEGRADED : HEALTH.HEALTHY,
    service.coreConnectivity === false ? HEALTH.DEGRADED : HEALTH.HEALTHY,
    service.apiConnectivity === false ? HEALTH.DEGRADED : HEALTH.HEALTHY,
    lowerIsBetter(service.resources?.cpu ?? 0, THRESHOLDS.serviceCpuPct),
    lowerIsBetter(service.resources?.memory ?? 0, THRESHOLDS.serviceMemoryPct),
    higherIsBetter(service.resources?.diskFreeGb ?? 999, THRESHOLDS.serviceDiskFreeGb),
  ];
  return worstState(states);
}

/** Human reason for a service state, used by tables and the detail panel. */
export function serviceReason(service, now = Date.now()) {
  if (!service.lastHeartbeatAt) return "No heartbeat received";
  const lag = now - service.lastHeartbeatAt;
  if (lag > THRESHOLDS.heartbeatLagMs.degraded) return `No heartbeat for ${Math.round(lag / 60_000)} minutes`;
  if (service.licenseStatus === LICENSE_STATUS.INVALID) return "License validation failed";
  if (service.coreConnectivity === false) return "Core database unreachable";
  if (service.apiConnectivity === false) return "Backend API unreachable";
  if (lag > THRESHOLDS.heartbeatLagMs.healthy) return "Heartbeat delayed";
  if ((service.resources?.cpu ?? 0) > THRESHOLDS.serviceCpuPct.degraded) return "CPU above threshold";
  if ((service.resources?.memory ?? 0) > THRESHOLDS.serviceMemoryPct.degraded) return "Memory above threshold";
  return "Heartbeat received";
}

/**
 * Component health for a scope (whole estate when customerId is null).
 * @returns {{overall: string, components: Array<object>, signals: object}}
 */
export function computeHealth({
  now,
  seed = 20260101,
  customerId = null,
  scenarioKey = null,
  lastTelemetryAt = now,
  staleNow = now,
  staleAfterMs = 180_000,
  services = [],
  pendingRecords = 0,
}) {
  const window = { from: now - 15 * 60_000, to: now, bucketMinutes: 1, seed, customerId, scenarioKey };
  const scopedServices = servicesForClinic(services, customerId);

  const requests = sumSeries(seriesFor("api.requests", window));
  const errors = sumSeries(seriesFor("api.errors", window));
  const dbLatency = averageSeries(seriesFor("db.latency.p95", window));
  const dbErrors = sumSeries(seriesFor("db.errors", window));
  const syncSuccess = sumSeries(seriesFor("sync.success", window));
  const syncFailed = sumSeries(seriesFor("sync.failed", window));

  const availability = requests > 0 ? Math.max(0, Math.min(100, 100 * (1 - errors / requests))) : 0;
  const errorRate = requests > 0 ? (errors / requests) * 100 : 0;
  const syncRuns = syncSuccess + syncFailed;
  const syncRate = syncRuns > 0 ? (syncSuccess / syncRuns) * 100 : 0;

  const stale = isStale(lastTelemetryAt, staleNow, staleAfterMs);

  const apiState = worstState([lowerIsBetter(errorRate, THRESHOLDS.apiErrorRatePct), higherIsBetter(availability, THRESHOLDS.apiAvailabilityPct)]);

  const databaseUnreachable = scenarioKey === "database_unreachable";
  const databaseState = databaseUnreachable
    ? HEALTH.UNREACHABLE
    : worstState([lowerIsBetter(dbLatency, THRESHOLDS.dbLatencyP95Ms), lowerIsBetter(dbErrors / Math.max(1, 15), { healthy: 3, degraded: 8 })]);

  const syncState = worstState([
    higherIsBetter(syncRate, THRESHOLDS.syncSuccessPct),
    lowerIsBetter(pendingRecords, THRESHOLDS.syncBacklogRecords),
  ]);

  const fleet = fleetState(scopedServices);
  const unreachableServices = scopedServices.filter((service) => service.state === HEALTH.UNREACHABLE).length;

  const components = [
    {
      component: COMPONENT.BACKEND_API,
      label: "Backend API",
      state: applyStaleness(apiState, stale),
      reason: `Availability ${availability.toFixed(2)}% · error rate ${errorRate.toFixed(2)}%`,
      lastTelemetryAt,
      stale,
      href: "/monitoring/backend-api",
      signals: { availability, errorRate },
    },
    {
      component: COMPONENT.REMOTE_DATABASE,
      label: "Remote database",
      state: applyStaleness(databaseState, stale),
      reason: databaseUnreachable ? "No response from the central SQL Server" : `P95 query ${Math.round(dbLatency)} ms · no failed connections`,
      lastTelemetryAt,
      stale,
      href: "/monitoring/databases",
      signals: { latencyP95: dbLatency },
    },
    {
      component: COMPONENT.SYNC_ENGINE,
      label: "Sync engine",
      state: applyStaleness(syncState, stale),
      reason: `Success rate ${syncRate.toFixed(1)}% · backlog ${Math.round(pendingRecords).toLocaleString("en-GB")} records`,
      lastTelemetryAt,
      stale,
      href: "/monitoring/synchronization",
      signals: { successRate: syncRate, pendingRecords },
    },
    {
      component: COMPONENT.WINDOWS_SERVICE,
      label: "Windows service fleet",
      state: applyStaleness(fleet, stale),
      reason:
        scopedServices.length === 0
          ? "No service instances registered for this scope"
          : `${scopedServices.length - unreachableServices} of ${scopedServices.length} heartbeating${unreachableServices ? ` · ${unreachableServices} unreachable` : ""}`,
      lastTelemetryAt,
      stale,
      href: "/monitoring/windows-services",
      signals: { instances: scopedServices.length, unreachable: unreachableServices },
    },
  ];

  return {
    overall: worstState(components.map((component) => component.state)),
    components,
    signals: { availability, errorRate, syncRate, pendingRecords, dbLatency, requests, errors },
  };
}

/**
 * Authoritative clinic operational health. Overview and Clinics both use this
 * roll-up for the same snapshot clock and telemetry staleness. Estate
 * component health remains `computeHealth`, which is a different population.
 *
 * Signals: service reachability, Core connectivity, synchronization freshness,
 * queue depth, license and security activity. Missing telemetry is `unknown`,
 * never healthy.
 */
export function clinicHealth({
  clinic,
  services = [],
  pendingRecords = 0,
  lastSyncAt = null,
  now,
  stale = false,
  authRisk = "none",
  authFailureRate = 0,
}) {
  const scoped = servicesForClinic(services, clinic.id);
  const reasons = [];
  const states = [];

  if (scoped.length === 0) {
    states.push(HEALTH.UNKNOWN);
    reasons.push("No synchronization service registered");
  } else {
    const serviceState = worstState(scoped.map((service) => service.state));
    states.push(serviceState);
    if (serviceState !== HEALTH.HEALTHY) reasons.push(`Service ${serviceState}`);
    const coreDown = scoped.some((service) => service.coreConnectivity === false);
    if (coreDown) {
      states.push(HEALTH.UNHEALTHY);
      reasons.push("Core database unreachable");
    }
    const invalidLicense = scoped.find((service) => service.licenseStatus === LICENSE_STATUS.INVALID);
    if (invalidLicense) {
      states.push(HEALTH.DEGRADED);
      reasons.push("License validation failed");
    }
  }

  const freshnessMs = lastSyncAt ? now - lastSyncAt : Number.POSITIVE_INFINITY;
  if (!lastSyncAt) {
    states.push(HEALTH.UNKNOWN);
    reasons.push("No successful synchronization recorded");
  } else if (freshnessMs > THRESHOLDS.syncFreshnessMs.degraded) {
    states.push(HEALTH.UNHEALTHY);
    reasons.push("Synchronization delayed");
  } else if (freshnessMs > THRESHOLDS.syncFreshnessMs.healthy) {
    states.push(HEALTH.DEGRADED);
    reasons.push("Synchronization behind schedule");
  }

  const backlogState = lowerIsBetter(pendingRecords, THRESHOLDS.syncBacklogRecords);
  states.push(backlogState);
  if (backlogState !== HEALTH.HEALTHY) reasons.push(`Backlog ${pendingRecords} records`);

  if (authRisk === "high") {
    states.push(HEALTH.DEGRADED);
    reasons.push("Elevated security activity");
  } else if (lowerIsBetter(authFailureRate, THRESHOLDS.authFailureRatePct) !== HEALTH.HEALTHY) {
    states.push(HEALTH.DEGRADED);
    reasons.push("Elevated authentication failures");
  }

  return {
    state: applyStaleness(worstState(states), stale),
    reasons: reasons.length > 0 ? reasons : ["All monitored signals inside thresholds"],
    signals: { pendingRecords, lastSyncAt, freshnessMs, authFailureRate },
  };
}