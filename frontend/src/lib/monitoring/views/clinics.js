import { CHART_COLORS, HEALTH_COLORS } from "../../chart-theme.js";
import { formatDecimal, formatNumber } from "../../format.js";
import { HEALTH, LICENSE_STATUS, OUTBOX_KIND, SEVERITY, SEVERITY_ORDER, SYNC_STATUS, entityLabel, getRange } from "../contracts.js";
import { THRESHOLDS, clinicHealth, worstState } from "../health.js";
import { servicesForClinic } from "../catalog.js";
import { worstRisk } from "../auth-events.js";
import { seriesFor } from "../metrics.js";
import { countBy, queryList, sumBy, telemetryBlock, windowFor } from "./shared.js";

const AUTH_WINDOW_MS = 60 * 60_000;

function authStatsByClinic(snapshot, now) {
  const stats = new Map();
  for (const record of snapshot.authEvents) {
    if (record.occurredAt < now - AUTH_WINDOW_MS) continue;
    const current = stats.get(record.customerId) ?? { events: 0, failures: 0, risks: [], reuse: 0 };
    current.events += 1;
    if (!record.succeeded) current.failures += 1;
    if (record.eventType === "RefreshReuseDetected" || record.eventType === "RegistrationRecoveryReuseDetected") current.reuse += 1;
    current.risks.push(record.derived.risk);
    stats.set(record.customerId, current);
  }
  return stats;
}

function clinicRow(snapshot, customer, { now, stale, authStats }) {
  const services = servicesForClinic(snapshot.services, customer.id);
  const remote = snapshot.queues[OUTBOX_KIND.REMOTE].byClinic[customer.id];
  const core = snapshot.queues[OUTBOX_KIND.CORE].byClinic[customer.id];
  const pending = (remote?.pending ?? 0) + (core?.pending ?? 0);
  const lastSyncAt = snapshot.lastSyncAt?.[customer.id] ?? null;
  const devices = snapshot.devices.filter((device) => device.customerId === customer.id);
  const auth = authStats.get(customer.id) ?? { events: 0, failures: 0, risks: [], reuse: 0 };
  const authFailureRate = auth.events > 0 ? (auth.failures / auth.events) * 100 : 0;
  const authRisk = worstRisk(auth.risks);

  const health = clinicHealth({
    clinic: customer,
    services: snapshot.services,
    pendingRecords: pending,
    lastSyncAt,
    now,
    stale,
    authRisk,
    authFailureRate,
  });

  const license = services.map((service) => service.licenseStatus);
  const licenseStatus = license.includes(LICENSE_STATUS.INVALID)
    ? LICENSE_STATUS.INVALID
    : license.includes(LICENSE_STATUS.EXPIRING)
      ? LICENSE_STATUS.EXPIRING
      : license.length === 0
        ? LICENSE_STATUS.UNVERIFIED
        : LICENSE_STATUS.VALID;

  const recentErrors = snapshot.events.filter(
    (event) => event.customerId === customer.id && event.timestamp >= now - AUTH_WINDOW_MS && SEVERITY_ORDER[event.severity] >= SEVERITY_ORDER[SEVERITY.ERROR],
  ).length;

  return {
    id: customer.id,
    name: customer.name,
    code: customer.code,
    region: customer.region,
    plan: customer.plan,
    health: health.state,
    reasons: health.reasons,
    services: services.map((service) => ({ id: service.id, hostname: service.hostname, state: service.state })),
    serviceLabel: services.length > 0 ? services.map((service) => service.hostname).join(", ") : "—",
    coreConnectivity: services.length === 0 ? null : services.every((service) => service.coreConnectivity !== false),
    lastSyncAt,
    lastSyncAgeMs: lastSyncAt ? now - lastSyncAt : null,
    lastMobileSyncAt: customer.lastSeenAt ?? null,
    lastMobileSyncAgeMs: customer.lastSeenAt ? now - customer.lastSeenAt : null,
    devices: devices.length,
    validSessions: devices.filter((device) => device.sessionValid).length,
    pending,
    remotePending: remote?.pending ?? 0,
    corePending: core?.pending ?? 0,
    recentErrors,
    licenseStatus,
    authFailureRate,
    authRisk,
    href: `/clinics/${customer.id}`,
  };
}

/**
 * Clinic inventory across every module.
 * Healthy-clinic counts use `clinicHealth`, the same roll-up as Overview.
 */
export function buildClinics(snapshot, options = {}) {
  const {
    filters = {},
    sort = { key: "health", dir: "desc" },
    page = 1,
    pageSize = 12,
    staleAfterMs = 180_000,
    realNow = Date.now(),
  } = options;

  const now = snapshot.clock;
  const telemetry = telemetryBlock(snapshot, { realNow, staleAfterMs });
  const authStats = authStatsByClinic(snapshot, now);
  const rows = snapshot.customers.map((customer) => clinicRow(snapshot, customer, { now, stale: telemetry.stale, authStats }));

  const healthy = rows.filter((row) => row.health === HEALTH.HEALTHY).length;
  const degraded = rows.filter((row) => row.health === HEALTH.DEGRADED).length;
  const failing = rows.filter((row) => row.health === HEALTH.UNHEALTHY || row.health === HEALTH.UNREACHABLE).length;
  const unknown = rows.filter((row) => row.health === HEALTH.UNKNOWN).length;
  const delayed = rows.filter((row) => !row.lastSyncAgeMs || row.lastSyncAgeMs > THRESHOLDS.syncFreshnessMs.healthy).length;

  const kpis = [
    {
      id: "clinics",
      label: "Clinics",
      value: rows.length,
      display: formatNumber(rows.length),
      context: `${formatNumber(new Set(rows.flatMap((row) => row.services.map((service) => service.id))).size)} service installations`,
      tooltip: "Customer tenants reporting telemetry in the console.",
    },
    {
      id: "healthy",
      label: "Healthy clinics",
      value: healthy,
      display: formatNumber(healthy),
      state: healthy === rows.length ? HEALTH.HEALTHY : HEALTH.DEGRADED,
      context: `${formatDecimal(rows.length ? (healthy / rows.length) * 100 : 0, 0)}% of clinics`,
      tooltip: "Clinics whose operational health is healthy: service reachability, Core connectivity, sync freshness, backlog, license and security activity, with fresh telemetry.",
    },
    {
      id: "degraded",
      label: "Degraded",
      value: degraded,
      display: formatNumber(degraded),
      state: degraded > 0 ? HEALTH.DEGRADED : HEALTH.HEALTHY,
      context: `${formatNumber(failing)} failing · ${formatNumber(unknown)} unknown`,
      tooltip: "Clinics with at least one warning signal. Unknown clinics are counted separately and never treated as healthy.",
    },
    {
      id: "devices",
      label: "Registered devices",
      value: sumBy(rows, "devices"),
      display: formatNumber(sumBy(rows, "devices")),
      context: `${formatNumber(sumBy(rows, "validSessions"))} valid sessions`,
      tooltip: "Devices registered per clinic. Sessions are credentials, not active usage.",
    },
    {
      id: "pending",
      label: "Pending records",
      value: sumBy(rows, "pending"),
      display: formatNumber(sumBy(rows, "pending")),
      context: "both outboxes combined",
      tooltip: "Records waiting in the remote and Core outboxes for these clinics.",
    },
    {
      id: "delayed",
      label: "Delayed synchronization",
      value: delayed,
      display: formatNumber(delayed),
      state: delayed > 0 ? HEALTH.DEGRADED : HEALTH.HEALTHY,
      context: "no success in 10 minutes",
      tooltip: "Clinics whose last successful Core synchronization is older than the freshness threshold.",
    },
  ];

  const list = queryList(rows, {
    filters: [
      (row) => !filters.health || row.health === filters.health,
      (row) => !filters.license || row.licenseStatus === filters.license,
      (row) => !filters.region || row.region === filters.region,
      (row) => !filters.connectivity || (filters.connectivity === "core" ? row.coreConnectivity !== false : row.devices > 0),
    ],
    search: filters.search ?? "",
    searchFields: ["id", "name", "code", "region", "serviceLabel"],
    sort,
    sorters: {
      name: "name",
      health: (row) => ({ unhealthy: 3, unreachable: 4, degraded: 1, unknown: 2, healthy: 0 })[row.health] ?? 0,
      pending: "pending",
      devices: "devices",
      lastSyncAt: (row) => row.lastSyncAgeMs ?? Number.MAX_SAFE_INTEGER,
      recentErrors: "recentErrors",
      licenseStatus: "licenseStatus",
    },
    page,
    pageSize,
  });

  const healthDistribution = [HEALTH.HEALTHY, HEALTH.DEGRADED, HEALTH.UNHEALTHY, HEALTH.UNREACHABLE, HEALTH.UNKNOWN].map((state) => ({
    key: state,
    label: state.charAt(0).toUpperCase() + state.slice(1),
    count: rows.filter((row) => row.health === state).length,
    color: HEALTH_COLORS[state],
  }));

  return {
    generatedAt: now,
    simulated: snapshot.simulated,
    telemetry,
    kpis,
    clinics: list,
    all: rows,
    charts: {
      health: healthDistribution,
      pending: rows
        .slice()
        .sort((a, b) => b.pending - a.pending)
        .slice(0, 10)
        .map((row) => ({ key: row.id, label: row.code, count: row.pending, color: CHART_COLORS.amber })),
    },
    facets: {
      health: [HEALTH.HEALTHY, HEALTH.DEGRADED, HEALTH.UNHEALTHY, HEALTH.UNREACHABLE, HEALTH.UNKNOWN].map((state) => ({ value: state, label: state })),
      licenses: Object.values(LICENSE_STATUS).map((value) => ({ value, label: value })),
      regions: [...new Set(rows.map((row) => row.region))].sort().map((region) => ({ value: region, label: region })),
    },
  };
}

/** Clinic detail: one tenant, every module, one snapshot. */
export function buildClinicDetail(snapshot, customerId, { rangeKey = "24h", staleAfterMs = 180_000, realNow = Date.now() } = {}) {
  const customer = snapshot.customers.find((item) => item.id === customerId);
  if (!customer) return null;

  const range = getRange(rangeKey);
  const now = snapshot.clock;
  const { from, to, bucketMinutes } = windowFor(range, now);
  const telemetry = telemetryBlock(snapshot, { realNow, staleAfterMs });
  const authStats = authStatsByClinic(snapshot, now);
  const row = clinicRow(snapshot, customer, { now, stale: telemetry.stale, authStats });

  const services = servicesForClinic(snapshot.services, customer.id);
  const remote = snapshot.queues[OUTBOX_KIND.REMOTE].byClinic[customer.id];
  const core = snapshot.queues[OUTBOX_KIND.CORE].byClinic[customer.id];

  const executions = snapshot.syncExecutions.filter((execution) => execution.customerId === customer.id && execution.startedAt >= from);
  const completed = executions.filter((execution) => execution.status === SYNC_STATUS.SUCCESS);
  const failures = executions.filter((execution) => execution.status === SYNC_STATUS.FAILED);
  const successRate = executions.length > 0 ? (completed.length / executions.length) * 100 : 0;

  const authRecords = snapshot.authEvents.filter((record) => record.customerId === customer.id && record.occurredAt >= from);
  const devices = snapshot.devices.filter((device) => device.customerId === customer.id);
  const events = snapshot.events.filter((event) => event.customerId === customer.id && event.timestamp >= from).slice(0, 40);

  const successSeries = seriesFor("sync.success", { from, to, bucketMinutes, seed: snapshot.seed, customerId, scenarioKey: snapshot.scenarioKey });
  const failedSeries = seriesFor("sync.failed", { from, to, bucketMinutes, seed: snapshot.seed, customerId, scenarioKey: snapshot.scenarioKey });
  const syncTrend = successSeries.map((point, index) => ({
    t: point.t,
    success: Math.round(point.value),
    failed: Math.round(failedSeries[index]?.value ?? 0),
  }));

  return {
    generatedAt: now,
    range: { key: range.key, label: range.label, from, to, bucketMinutes },
    telemetry,
    clinic: { ...customer, health: row.health, reasons: row.reasons, licenseStatus: row.licenseStatus },
    kpis: [
      {
        id: "health",
        label: "Operational health",
        value: row.health,
        display: row.health.charAt(0).toUpperCase() + row.health.slice(1),
        state: row.health,
        context: row.reasons[0],
        tooltip: "Worst state across service reachability, Core connectivity, sync freshness, backlog, license and security activity.",
      },
      {
        id: "pending",
        label: "Pending records",
        value: row.pending,
        display: formatNumber(row.pending),
        state: row.pending > THRESHOLDS.syncBacklogRecords.healthy ? HEALTH.DEGRADED : HEALTH.HEALTHY,
        context: `${formatNumber(remote?.pending ?? 0)} remote · ${formatNumber(core?.pending ?? 0)} core`,
        tooltip: "Records waiting in this clinic's two outboxes.",
      },
      {
        id: "last_sync",
        label: "Last Core sync",
        value: row.lastSyncAgeMs ?? null,
        display: row.lastSyncAgeMs === null ? "never" : `${formatDecimal(row.lastSyncAgeMs / 60_000, 0)}m ago`,
        state: !row.lastSyncAgeMs ? HEALTH.UNKNOWN : row.lastSyncAgeMs > THRESHOLDS.syncFreshnessMs.healthy ? HEALTH.DEGRADED : HEALTH.HEALTHY,
        context: `${formatNumber(executions.length)} executions in range`,
        tooltip: "Time since the last successful synchronization for this clinic.",
      },
      {
        id: "success_rate",
        label: "Sync success rate",
        value: Number(successRate.toFixed(1)),
        display: formatDecimal(successRate, 1),
        unit: "%",
        state: successRate >= THRESHOLDS.syncSuccessPct.healthy ? HEALTH.HEALTHY : successRate >= THRESHOLDS.syncSuccessPct.degraded ? HEALTH.DEGRADED : HEALTH.UNHEALTHY,
        context: `${formatNumber(failures.length)} failed runs`,
        tooltip: "Successful executions divided by all executions for this clinic in the selected range.",
      },
      {
        id: "devices",
        label: "Devices",
        value: devices.length,
        display: formatNumber(devices.length),
        context: `${formatNumber(row.validSessions)} valid sessions`,
        tooltip: "Registered mobile installations and their valid provider sessions.",
      },
      {
        id: "security",
        label: "Auth failures",
        value: authRecords.filter((record) => !record.succeeded).length,
        display: formatNumber(authRecords.filter((record) => !record.succeeded).length),
        state: row.authFailureRate > 15 ? HEALTH.DEGRADED : undefined,
        context: `${formatNumber(authRecords.length)} audit records`,
        tooltip: "Failed authentication records for this clinic in the selected range.",
      },
    ],
    charts: {
      syncTrend,
      outbox: [...(remote?.byEntity ?? [])]
        .map((entry) => ({ key: entry.key, label: entityLabel(entry.key), count: entry.value, color: CHART_COLORS.amber }))
        .filter((entry) => entry.count > 0)
        .sort((a, b) => b.count - a.count)
        .slice(0, 8),
      auth: countBy(authRecords, (record) => record.derived.category).map((entry) => ({ key: entry.key, label: entry.key, count: entry.count, color: CHART_COLORS.blue })),
    },
    services: services.map((service) => ({
      id: service.id,
      hostname: service.hostname,
      version: service.version,
      state: service.state,
      reason: service.reason,
      lastHeartbeatAt: service.lastHeartbeatAt,
      lastSyncAt: service.lastSyncAt,
      licenseStatus: service.licenseStatus,
      coreConnectivity: service.coreConnectivity,
      apiConnectivity: service.apiConnectivity,
      resources: service.resources,
      href: "/monitoring/windows-services",
    })),
    sync: {
      executions: executions.slice(0, 15),
      failures: failures.slice(0, 8),
      running: executions.filter((execution) => execution.status === SYNC_STATUS.RUNNING),
      lastSyncAt: row.lastSyncAt,
      successRate,
    },
    outbox: {
      remote: { ...remote, byEntity: (remote?.byEntity ?? []).map((entry) => ({ ...entry, label: entityLabel(entry.key) })) },
      core: { ...core, byEntity: (core?.byEntity ?? []).map((entry) => ({ ...entry, label: entityLabel(entry.key) })) },
      pending: row.pending,
    },
    security: {
      records: authRecords.slice(0, 20),
      failures: authRecords.filter((record) => !record.succeeded).length,
      reuse: authRecords.filter((record) => record.eventType === "RefreshReuseDetected").length,
      lockouts: authRecords.filter((record) => record.eventType === "AccountLocked").length,
      denied: authRecords.filter((record) => record.eventType === "MobileSyncDenied" || record.eventType === "CoreSyncDenied").length,
      risk: worstRisk(authRecords.map((record) => record.derived.risk)),
    },
    devices: {
      list: devices.slice(0, 20),
      total: devices.length,
      validSessions: devices.filter((device) => device.sessionValid).length,
      locked: devices.filter((device) => device.locked).length,
    },
    events,
    state: worstState([row.health]),
  };
}