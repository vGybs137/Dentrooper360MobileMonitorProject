import { CHART_COLORS, HEALTH_COLORS } from "../../chart-theme.js";
import { formatDecimal, formatNumber } from "../../format.js";
import { HEALTH, LICENSE_STATUS, LICENSE_STATUS_LABEL, SEVERITY_ORDER, SEVERITY, getRange } from "../contracts.js";
import { THRESHOLDS, worstState } from "../health.js";
import { servicesForClinic } from "../catalog.js";
import { hash01, hashString } from "../random.js";
import { countBy, queryList, telemetryBlock, windowFor } from "./shared.js";

/**
 * Windows service fleet view model.
 *
 * Resource usage, heartbeat history and restart history are simulated
 * extensions: the Windows service does not report them today, and the UI labels
 * them accordingly rather than implying production coverage.
 */
export function buildServices(snapshot, options = {}) {
  const {
    customerId = null,
    filters = {},
    sort = { key: "hostname", dir: "asc" },
    page = 1,
    pageSize = 12,
    staleAfterMs = 180_000,
    realNow = Date.now(),
    rangeKey = "24h",
  } = options;

  const range = getRange(rangeKey);
  const now = snapshot.clock;
  const telemetry = telemetryBlock(snapshot, { realNow, staleAfterMs });

  const scoped = servicesForClinic(snapshot.services, customerId).map((service) => {
    const clinics = service.clinicIds
      .map((id) => snapshot.customers.find((customer) => customer.id === id))
      .filter(Boolean)
      .map((customer) => ({ id: customer.id, name: customer.name, code: customer.code }));
    const lastSyncAt = service.lastSyncAt ?? null;
    const eligible =
      service.licenseStatus === LICENSE_STATUS.VALID &&
      service.coreConnectivity !== false &&
      service.apiConnectivity !== false &&
      service.state !== HEALTH.UNREACHABLE &&
      service.state !== HEALTH.UNKNOWN;
    return {
      ...service,
      clinics,
      clinicCount: clinics.length,
      eligibleClinics: eligible ? clinics.length : 0,
      lastSyncAgeMs: lastSyncAt ? now - lastSyncAt : null,
      heartbeatAgeMs: service.lastHeartbeatAt ? now - service.lastHeartbeatAt : null,
      eligible,
    };
  });

  const healthy = scoped.filter((service) => service.state === HEALTH.HEALTHY).length;
  const degraded = scoped.filter((service) => service.state === HEALTH.DEGRADED).length;
  const unhealthy = scoped.filter((service) => service.state === HEALTH.UNHEALTHY || service.state === HEALTH.UNREACHABLE).length;
  const unknown = scoped.filter((service) => service.state === HEALTH.UNKNOWN).length;
  const licenseIssues = scoped.filter((service) => service.licenseStatus === LICENSE_STATUS.INVALID || service.licenseStatus === LICENSE_STATUS.EXPIRING);
  const managedClinics = new Set(scoped.flatMap((service) => service.clinics.map((clinic) => clinic.id)));
  const eligibleClinics = scoped.reduce((sum, service) => sum + service.eligibleClinics, 0);

  const kpis = [
    {
      id: "instances",
      label: "Service instances",
      value: scoped.length,
      display: formatNumber(scoped.length),
      context: `${formatNumber(managedClinics.size)} clinics managed`,
      tooltip: "Windows synchronization installations reporting for the selected scope. One installation can manage several clinics.",
      href: "/monitoring/windows-services",
    },
    {
      id: "healthy",
      label: "Healthy",
      value: healthy,
      display: formatNumber(healthy),
      state: HEALTH.HEALTHY,
      context: `${formatDecimal(scoped.length ? (healthy / scoped.length) * 100 : 0, 0)}% of instances`,
      tooltip: "Instances heartbeating inside the healthy lag threshold with connectivity and resources inside limits.",
    },
    {
      id: "degraded",
      label: "Degraded",
      value: degraded,
      display: formatNumber(degraded),
      state: degraded > 0 ? HEALTH.DEGRADED : HEALTH.HEALTHY,
      context: "heartbeat or resource pressure",
      tooltip: "Instances still reporting but breaching a warning threshold.",
    },
    {
      id: "failing",
      label: "Unhealthy or unreachable",
      value: unhealthy,
      display: formatNumber(unhealthy),
      state: unhealthy > 0 ? HEALTH.UNHEALTHY : HEALTH.HEALTHY,
      context: `${formatNumber(unknown)} unknown`,
      tooltip: "Instances not reporting, or failing. A missed heartbeat means the service is not reporting, not necessarily stopped.",
    },
    {
      id: "eligible",
      label: "Eligible clinics",
      value: eligibleClinics,
      display: formatNumber(eligibleClinics),
      context: `of ${formatNumber(managedClinics.size)} managed`,
      tooltip: "Clinics whose installation has a valid license, Core and API connectivity, and a fresh heartbeat.",
    },
    {
      id: "licenses",
      label: "License issues",
      value: licenseIssues.length,
      display: formatNumber(licenseIssues.length),
      state: licenseIssues.length > 0 ? HEALTH.DEGRADED : HEALTH.HEALTHY,
      context: licenseIssues.length > 0 ? licenseIssues.map((service) => service.hostname).slice(0, 2).join(", ") : "all valid",
      tooltip: "Installations whose license is invalid or expiring. Validation status is derived, not reported by the service.",
    },
    {
      id: "cpu",
      label: "Mean CPU",
      value: Math.round(scoped.reduce((sum, service) => sum + service.resources.cpu, 0) / Math.max(1, scoped.length)),
      display: `${formatNumber(Math.round(scoped.reduce((sum, service) => sum + service.resources.cpu, 0) / Math.max(1, scoped.length)))}%`,
      context: "simulated extension",
      tooltip: "Mean CPU utilization across the fleet. Resource usage is a simulated extension pending instrumentation.",
    },
    {
      id: "memory",
      label: "Mean memory",
      value: Math.round(scoped.reduce((sum, service) => sum + service.resources.memory, 0) / Math.max(1, scoped.length)),
      display: `${formatNumber(Math.round(scoped.reduce((sum, service) => sum + service.resources.memory, 0) / Math.max(1, scoped.length)))}%`,
      context: "simulated extension",
      tooltip: "Mean memory utilization across the fleet. Simulated extension pending instrumentation.",
    },
  ];

  const list = queryList(scoped, {
    filters: [
      (service) => !filters.state || service.state === filters.state,
      (service) => !filters.license || service.licenseStatus === filters.license,
      (service) => !filters.connectivity || (filters.connectivity === "core" ? service.coreConnectivity : service.apiConnectivity),
      (service) => !filters.version || service.version === filters.version,
    ],
    search: filters.search ?? "",
    searchFields: ["id", "hostname", "version", (service) => service.clinics.map((clinic) => clinic.name).join(" ")],
    sort,
    sorters: {
      hostname: "hostname",
      state: "state",
      version: "version",
      lastHeartbeatAt: "lastHeartbeatAt",
      uptimeMs: "uptimeMs",
      clinicCount: "clinicCount",
      licenseStatus: "licenseStatus",
      lastSyncAt: "lastSyncAt",
    },
    page,
    pageSize,
  });

  const healthDistribution = [
    HEALTH.HEALTHY,
    HEALTH.DEGRADED,
    HEALTH.UNHEALTHY,
    HEALTH.UNREACHABLE,
    HEALTH.UNKNOWN,
  ].map((state) => ({
    key: state,
    label: state.charAt(0).toUpperCase() + state.slice(1),
    count: scoped.filter((service) => service.state === state).length,
    color: HEALTH_COLORS[state],
  }));

  const versions = countBy(scoped, "version").map((entry) => ({ key: entry.key, label: `v${entry.key}`, count: entry.count, color: entry.key === "3.4.1" ? CHART_COLORS.green : CHART_COLORS.amber }));

  return {
    generatedAt: now,
    simulated: snapshot.simulated,
    range: { key: range.key, label: range.label, from: now - range.minutes * 60_000, to: now, bucketMinutes: range.bucketMinutes },
    scope: { customerId, customerName: customerId ? snapshot.customers.find((customer) => customer.id === customerId)?.name ?? null : null },
    telemetry,
    kpis,
    charts: { health: healthDistribution, versions },
    services: list,
    all: scoped,
    facets: {
      states: [HEALTH.HEALTHY, HEALTH.DEGRADED, HEALTH.UNHEALTHY, HEALTH.UNREACHABLE, HEALTH.UNKNOWN].map((state) => ({ value: state, label: state })),
      licenses: Object.entries(LICENSE_STATUS_LABEL).map(([value, label]) => ({ value, label })),
      versions: countBy(scoped, "version").map((entry) => ({ value: entry.key, label: `v${entry.key}` })),
    },
    clinicsForFilter: snapshot.customers.map((customer) => ({ id: customer.id, name: customer.name })),
  };
}

/** Full drill-down for one installation. */
export function buildServiceDetail(snapshot, serviceId, { rangeKey = "24h", realNow = Date.now(), staleAfterMs = 180_000 } = {}) {
  const service = snapshot.services.find((item) => item.id === serviceId);
  if (!service) return null;

  const now = snapshot.clock;
  const range = getRange(rangeKey);
  const { from } = windowFor(range, now);
  const clinics = service.clinicIds
    .map((id) => snapshot.customers.find((customer) => customer.id === id))
    .filter(Boolean)
    .map((customer) => ({
      id: customer.id,
      name: customer.name,
      code: customer.code,
      lastSyncAt: snapshot.lastSyncAt?.[customer.id] ?? null,
      pending: (snapshot.queues.remote.byClinic[customer.id]?.pending ?? 0) + (snapshot.queues.core.byClinic[customer.id]?.pending ?? 0),
      eligible: service.licenseStatus === LICENSE_STATUS.VALID && service.coreConnectivity !== false && service.apiConnectivity !== false,
    }));

  const executions = snapshot.syncExecutions.filter((execution) => execution.serviceInstanceId === service.id).slice(0, 20);
  const events = snapshot.events.filter((event) => event.instanceId === service.id || (event.component === "windows_service" && service.clinicIds.includes(event.customerId))).slice(0, 24);

  // Restart history is a simulated extension: derived deterministically per instance.
  const seed = snapshot.seed ?? 20260101;
  const restartCount = 1 + Math.round(hash01(seed ^ hashString(service.id), 3) * 3);
  const restarts = Array.from({ length: restartCount }).map((_, index) => ({
    at: now - (index + 1) * 86_400_000 * (2 + Math.round(hash01(seed ^ hashString(service.id), index + 11) * 5)),
    reason: index === 0 ? "Service update" : "Host reboot",
    version: service.version,
  }));

  // Outages are inferred from the recorded heartbeat history, not invented.
  const outages = [];
  let open = null;
  for (const point of service.heartbeatHistory) {
    const lagging = point.lagMs > THRESHOLDS.heartbeatLagMs.degraded;
    if (lagging && !open) open = { from: point.t, to: point.t };
    else if (lagging && open) open.to = point.t;
    else if (!lagging && open) {
      outages.push({ ...open, durationMs: open.to - open.from });
      open = null;
    }
  }
  if (open) outages.push({ ...open, to: now, durationMs: now - open.from, ongoing: true });

  const failures = executions.filter((execution) => execution.status !== "success" && execution.status !== "running").length;

  return {
    service,
    clinics,
    executions,
    events,
    restarts,
    outages,
    metrics: {
      heartbeatAgeMs: service.lastHeartbeatAt ? now - service.lastHeartbeatAt : null,
      uptimeMs: service.uptimeMs,
      lastSyncAt: service.lastSyncAt ?? null,
      failureRate: executions.length > 0 ? (failures / executions.length) * 100 : 0,
      stale: telemetryBlock(snapshot, { realNow, staleAfterMs }).stale,
      worstSeverity: events.reduce((worst, event) => (SEVERITY_ORDER[event.severity] > SEVERITY_ORDER[worst] ? event.severity : worst), SEVERITY.DEBUG),
      rangeFrom: from,
      state: worstState([service.state]),
    },
    license: {
      status: service.licenseStatus,
      label: LICENSE_STATUS_LABEL[service.licenseStatus] ?? service.licenseStatus,
      failureReason: service.licenseFailureReason,
    },
  };
}