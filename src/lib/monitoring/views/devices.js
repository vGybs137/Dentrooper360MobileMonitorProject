import { CHART_COLORS } from "../../chart-theme.js";
import { formatNumber, formatPercent } from "../../format.js";
import { DEVICE_REPORTING, DEVICE_REPORTING_LABEL, HEALTH, getRange } from "../contracts.js";
import { ratePercent, round } from "../api-metrics.js";
import { deviceReporting, deviceState } from "../observability.js";
import { countBy, distribution, queryList, telemetryBlock, windowFor } from "./shared.js";

const STATE_COLORS = {
  [HEALTH.HEALTHY]: CHART_COLORS.green,
  [HEALTH.DEGRADED]: CHART_COLORS.amber,
  [HEALTH.UNHEALTHY]: CHART_COLORS.red,
  [HEALTH.UNKNOWN]: CHART_COLORS.slate,
};

/**
 * Device inventory.
 *
 * A pairing record is one device/clinic membership. A physical device can hold
 * several memberships, so `pairingRecords` is not `devices`.
 */
export function buildDevices(snapshot, { filters = {}, sort = { key: "lastTelemetryAt", dir: "desc" }, page = 1, pageSize = 12, realNow = Date.now(), staleAfterMs = 180_000 } = {}) {
  const telemetry = telemetryBlock(snapshot, { realNow, staleAfterMs });

  const rows = snapshot.devices.map((device) => {
    const health = deviceState(device, snapshot.clock);
    return {
      ...device,
      state: health.state,
      reasons: health.reasons,
      reporting: health.reporting,
      syncDelayed: health.syncDelayed,
      pairingRecords: device.clinicIds?.length ?? 1,
      clinicNames: (device.clinicIds ?? [device.customerId]).map((clinicId) => snapshot.customers.find((customer) => customer.id === clinicId)?.name ?? clinicId),
      syncAgeMs: device.lastSyncAt ? snapshot.clock - device.lastSyncAt : null,
      telemetryAgeMs: device.lastTelemetryAt ? snapshot.clock - device.lastTelemetryAt : null,
      sessionCount: device.sessionCount ?? (device.sessionValid ? 1 : 0),
      errorCount: device.errorCount ?? 0,
      runtimeErrors: snapshot.mobileErrors.filter((error) => error.deviceId === device.id).length,
    };
  });

  const filtered = queryList(rows, {
    filters: [
      filters.clinic ? (row) => (row.clinicIds ?? []).includes(filters.clinic) : null,
      filters.platform ? (row) => row.platform === filters.platform : null,
      filters.version ? (row) => row.appVersion === filters.version : null,
      filters.lock === "locked" ? (row) => row.locked : null,
      filters.lock === "unlocked" ? (row) => !row.locked : null,
      filters.freshness ? (row) => row.reporting === filters.freshness : null,
      filters.sync === "delayed" ? (row) => row.syncDelayed : null,
      filters.sync === "current" ? (row) => !row.syncDelayed : null,
    ].filter(Boolean),
    search: filters.search ?? "",
    searchFields: ["id", "name", "model", "appVersion", "osVersion", "deviceId"],
    sort,
    page,
    pageSize,
  });

  const reporting = rows.filter((row) => row.reporting === DEVICE_REPORTING.REPORTING).length;
  const locked = rows.filter((row) => row.locked).length;
  const delayedSync = rows.filter((row) => row.syncDelayed).length;
  const pairingRecords = rows.reduce((sum, row) => sum + row.pairingRecords, 0);
  const sessions = rows.reduce((sum, row) => sum + row.sessionCount, 0);
  const runtimeErrors = rows.reduce((sum, row) => sum + row.runtimeErrors, 0);

  const kpis = [
    { id: "pairings", label: "Pairing records", value: pairingRecords, display: formatNumber(pairingRecords), context: `${rows.length} physical devices`, tooltip: "One pairing record per device/clinic membership. Several records can describe one device." },
    { id: "devices", label: "Physical devices", value: rows.length, display: formatNumber(rows.length), context: `${new Set(rows.map((row) => row.platform)).size} platforms`, tooltip: "Distinct device identifiers observed in telemetry." },
    {
      id: "reporting",
      label: "Reporting now",
      value: reporting,
      display: formatNumber(reporting),
      context: `${formatPercent(ratePercent(reporting, rows.length) ?? 0, 0)} of devices`,
      state: ratePercent(reporting, rows.length) !== null && ratePercent(reporting, rows.length) < 70 ? HEALTH.DEGRADED : HEALTH.HEALTHY,
      tooltip: "Devices with telemetry inside the reporting window.",
    },
    {
      id: "locked",
      label: "Locked devices",
      value: locked,
      display: formatNumber(locked),
      context: locked > 0 ? "Repeated pairing failures" : "None locked",
      state: locked > 0 ? HEALTH.DEGRADED : HEALTH.HEALTHY,
      tooltip: "Devices locked after repeated pairing failures. Monitoring is read-only; unlocking is not available here.",
    },
    { id: "sessions", label: "Valid sessions", value: sessions, display: formatNumber(sessions), context: `${formatNumber(rows.length - sessions)} without a session`, tooltip: "Devices holding a valid session right now. A registered device may have none." },
    { id: "sync", label: "Delayed sync", value: delayedSync, display: formatNumber(delayedSync), context: "Beyond 6 hours", state: delayedSync > 0 ? HEALTH.DEGRADED : HEALTH.HEALTHY, tooltip: "Devices whose last successful synchronization is older than the freshness threshold." },
    { id: "errors", label: "Recent runtime errors", value: runtimeErrors, display: formatNumber(runtimeErrors), context: "Across all devices", tooltip: "Sanitized runtime errors attributed to these devices." },
  ];

  return {
    generatedAt: snapshot.clock,
    simulated: snapshot.simulated,
    telemetry,
    kpis,
    devices: filtered,
    all: rows,
    summary: { devices: rows.length, pairingRecords, reporting, locked, sessions, delayedSync, runtimeErrors, avgPerDevice: round(pairingRecords / Math.max(1, rows.length), 2) },
    charts: {
      platforms: distribution(countBy(rows, "platform"), (key) => (key === "ios" ? "iOS" : "Android"), (key) => (key === "ios" ? CHART_COLORS.blue : CHART_COLORS.green)),
      versions: distribution(countBy(rows, "appVersion"), (key) => key, () => CHART_COLORS.blue),
      reporting: distribution(
        countBy(rows, "reporting"),
        (key) => DEVICE_REPORTING_LABEL[key] ?? key,
        (key) => (key === DEVICE_REPORTING.REPORTING ? CHART_COLORS.green : key === DEVICE_REPORTING.DELAYED ? CHART_COLORS.amber : CHART_COLORS.slate),
      ),
      states: distribution(countBy(rows, "state"), (key) => key, (key) => STATE_COLORS[key] ?? CHART_COLORS.slate),
    },
    facets: {
      platforms: [{ value: "ios", label: "iOS" }, { value: "android", label: "Android" }],
      versions: [...new Set(rows.map((row) => row.appVersion))].sort().map((version) => ({ value: version, label: version })),
      freshness: Object.values(DEVICE_REPORTING).map((value) => ({ value, label: DEVICE_REPORTING_LABEL[value] })),
    },
  };
}

/** Device drill-down: memberships, pairing history, security, sync, local database and errors. */
export function buildDeviceDetail(snapshot, deviceId, { rangeKey, realNow = Date.now() } = {}) {
  const device = snapshot.devices.find((item) => item.id === deviceId);
  if (!device) return null;
  const range = getRange(rangeKey);
  const { from, to } = windowFor(range, snapshot.clock);
  const health = deviceState(device, snapshot.clock);
  const clinicIds = device.clinicIds ?? [device.customerId];

  const clinics = clinicIds.map((clinicId) => {
    const customer = snapshot.customers.find((item) => item.id === clinicId);
    const service = snapshot.services.find((item) => item.clinicIds?.includes(clinicId)) ?? null;
    return {
      id: clinicId,
      name: customer?.name ?? clinicId,
      code: customer?.code ?? null,
      region: customer?.region ?? null,
      serviceId: service?.id ?? null,
      serviceHostname: service?.hostname ?? null,
      primary: clinicId === device.customerId,
    };
  });

  const authRecords = snapshot.authEvents.filter((record) => record.deviceId === device.id).slice(0, 25);
  const syncHistory = snapshot.syncExecutions.filter((execution) => clinicIds.includes(execution.customerId)).slice(0, 15);
  const errors = snapshot.mobileErrors.filter((error) => error.deviceId === device.id && error.occurredAt >= from).slice(0, 25);
  const perf = snapshot.mobilePerf.filter((sample) => sample.deviceId === device.id && sample.occurredAt >= from).slice(0, 40);
  const network = snapshot.networkSamples.filter((sample) => sample.deviceId === device.id && sample.occurredAt >= from).slice(0, 30);
  const events = snapshot.events
    .filter((event) => event.customerId && clinicIds.includes(event.customerId) && (event.metadata?.deviceId === device.id || event.component === "mobile_app"))
    .slice(0, 15);

  const pairingHistory = clinicIds.map((clinicId, index) => ({
    clinicId,
    clinicName: clinics.find((clinic) => clinic.id === clinicId)?.name ?? clinicId,
    pairedAt: device.pairedAt - index * 86_400_000 * 12,
    lastSeenAt: device.lastSeenAt,
    status: device.locked ? "locked" : "active",
  }));

  const lastSyncAt = syncHistory[0]?.completedAt ?? device.lastSyncAt ?? null;

  return {
    device,
    health,
    clinics,
    pairingHistory,
    authRecords,
    sessions: { count: device.sessionCount ?? 0, sessionId: device.sessionId ?? null, valid: Boolean(device.sessionValid) && !device.locked, locked: Boolean(device.locked), lockedUntil: device.lockedUntil ?? null },
    syncHistory,
    lastSyncAt,
    errors,
    perf,
    network,
    events,
    localDb: device.localDb,
    appVersion: device.appVersion,
    window: { from, to, bucketMinutes: range.bucketMinutes },
  };
}