import { CHART_COLORS } from "../../chart-theme.js";
import { formatNumber, formatPercent } from "../../format.js";
import {
  DB_ENGINE,
  DB_ENGINE_LABEL,
  DB_METRIC_LABEL,
  DB_METRIC_SUPPORT,
  DB_METRIC_UNAVAILABLE,
  HEALTH,
  MIGRATION_STATUS,
  MIGRATION_STATUS_LABEL,
  getRange,
} from "../contracts.js";
import { averageSeries, seriesFor, sumSeries } from "../metrics.js";
import { ratePercent, round, summariseSamples } from "../api-metrics.js";
import { countBy, distribution, queryList, telemetryBlock, windowFor } from "./shared.js";

const ENGINE_COLORS = {
  [DB_ENGINE.REMOTE_SQLSERVER]: CHART_COLORS.blue,
  [DB_ENGINE.CORE_SQLSERVER]: CHART_COLORS.teal,
  [DB_ENGINE.MOBILE_SQLITE]: CHART_COLORS.violet,
};

const MIGRATION_COLORS = {
  [MIGRATION_STATUS.CURRENT]: CHART_COLORS.green,
  [MIGRATION_STATUS.PENDING]: CHART_COLORS.amber,
  [MIGRATION_STATUS.FAILED]: CHART_COLORS.red,
  [MIGRATION_STATUS.UNKNOWN]: CHART_COLORS.slate,
};

/** Every metric an engine reports, with its provenance and collection interval. */
export function supportMatrix(engine) {
  return Object.entries(DB_METRIC_SUPPORT[engine] ?? {}).map(([metric, source]) => ({
    metric,
    label: DB_METRIC_LABEL[metric] ?? metric,
    source,
    available: source !== DB_METRIC_UNAVAILABLE,
    intervalSeconds: source === DB_METRIC_UNAVAILABLE ? null : 60,
  }));
}

export function instanceState(instance, { stale = false, now = Date.now() } = {}) {
  if (stale) return { state: HEALTH.UNKNOWN, reason: "Telemetry is stale" };
  if (!instance.connected) return { state: HEALTH.UNREACHABLE, reason: "No connectivity" };
  const checkAge = instance.lastCheckAt ? now - instance.lastCheckAt : null;
  if (checkAge === null) return { state: HEALTH.UNKNOWN, reason: "No connectivity check recorded" };
  if (checkAge > 10 * 60_000) return { state: HEALTH.UNKNOWN, reason: "Connectivity check is old" };
  if (instance.latencyP95Ms > 800) return { state: HEALTH.UNHEALTHY, reason: "Query latency above threshold" };
  if (instance.latencyP95Ms > 300 || instance.failedOperations > 4) return { state: HEALTH.DEGRADED, reason: "Elevated query latency or failed operations" };
  return { state: HEALTH.HEALTHY, reason: "Connected and inside thresholds" };
}

function sqliteSummary(devices) {
  const initialized = devices.filter((device) => device.localDb?.initialized).length;
  const failed = devices.filter((device) => device.localDb?.migrationStatus === MIGRATION_STATUS.FAILED).length;
  const pending = devices.filter((device) => device.localDb?.migrationStatus === MIGRATION_STATUS.PENDING).length;
  const sizes = devices.map((device) => device.localDb?.sizeMb ?? 0);
  const queryTimes = devices.map((device) => device.localDb?.queryP50Ms ?? 0);
  const pendingChanges = devices.reduce((sum, device) => sum + (device.localDb?.pendingChanges ?? 0), 0);
  const failures = devices.reduce((sum, device) => sum + (device.localDb?.failures ?? 0), 0);
  return {
    devices: devices.length,
    initialized,
    failed,
    pending,
    avgSizeMb: sizes.length > 0 ? Math.round(sizes.reduce((sum, value) => sum + value, 0) / sizes.length) : 0,
    totalSizeMb: sizes.reduce((sum, value) => sum + value, 0),
    queryP50Ms: queryTimes.length > 0 ? Math.round(queryTimes.reduce((sum, value) => sum + value, 0) / queryTimes.length) : 0,
    pendingChanges,
    failures,
    schemaVersion: devices[0]?.localDb?.schemaVersion ?? null,
  };
}

export function buildDatabases(
  snapshot,
  { rangeKey, customerId = null, filters = {}, sort = { key: "engine", dir: "asc" }, page = 1, pageSize = 10, realNow = Date.now(), staleAfterMs = 180_000 } = {},
) {
  const range = getRange(rangeKey);
  const { from, to } = windowFor(range, snapshot.clock);
  const telemetry = telemetryBlock(snapshot, { realNow, staleAfterMs });
  const scopedDevices = snapshot.devices.filter((device) => !customerId || device.clinicIds?.includes(customerId) || device.customerId === customerId);

  const allInstances = snapshot.dbInstances
    .filter((instance) => (customerId ? instance.customerId === customerId : true))
    .map((instance) => {
      const health = instanceState(instance, { stale: telemetry.stale, now: snapshot.clock });
      return {
        ...instance,
        state: health.state,
        reason: health.reason,
        support: supportMatrix(instance.engine),
        unsupportedCount: supportMatrix(instance.engine).filter((entry) => !entry.available).length,
      };
    });

  const sqlite = sqliteSummary(scopedDevices);
  const connected = allInstances.filter((instance) => instance.connected).length;

  const queries = sumSeries(seriesFor("db.queries", { from, to, bucketMinutes: range.bucketMinutes, seed: snapshot.seed, customerId, scenarioKey: snapshot.scenarioKey }));
  const errors = Math.round(sumSeries(seriesFor("db.errors", { from, to, bucketMinutes: range.bucketMinutes, seed: snapshot.seed, customerId, scenarioKey: snapshot.scenarioKey })));
  const txFailures = Math.round(sumSeries(seriesFor("db.tx_failures", { from, to, bucketMinutes: range.bucketMinutes, seed: snapshot.seed, customerId, scenarioKey: snapshot.scenarioKey })));
  const deadlocks = Math.round(sumSeries(seriesFor("db.deadlocks", { from, to, bucketMinutes: range.bucketMinutes, seed: snapshot.seed, customerId, scenarioKey: snapshot.scenarioKey })));
  const queryP95 = Math.round(averageSeries(seriesFor("db.latency.p95", { from, to, bucketMinutes: range.bucketMinutes, seed: snapshot.seed, customerId, scenarioKey: snapshot.scenarioKey })));
  const storagePct = Math.round(averageSeries(seriesFor("db.storage", { from, to, bucketMinutes: range.bucketMinutes, seed: snapshot.seed, customerId, scenarioKey: snapshot.scenarioKey })));

  const remote = allInstances.find((instance) => instance.engine === DB_ENGINE.REMOTE_SQLSERVER) ?? null;
  const cores = allInstances.filter((instance) => instance.engine === DB_ENGINE.CORE_SQLSERVER);
  const pendingMigrations = allInstances.filter((instance) => instance.migrationStatus === MIGRATION_STATUS.PENDING).length + sqlite.pending;
  const failedMigrations = allInstances.filter((instance) => instance.migrationStatus === MIGRATION_STATUS.FAILED).length + sqlite.failed;
  const lastCheckAt = allInstances.reduce((latest, instance) => Math.max(latest, instance.lastCheckAt ?? 0), 0) || null;
  const lastSuccessAt = allInstances.reduce((latest, instance) => Math.max(latest, instance.lastSuccessAt ?? 0), 0) || null;

  const querySeries = seriesFor("db.queries", { from, to, bucketMinutes: range.bucketMinutes, seed: snapshot.seed, customerId, scenarioKey: snapshot.scenarioKey });
  const errorSeries = seriesFor("db.errors", { from, to, bucketMinutes: range.bucketMinutes, seed: snapshot.seed, customerId, scenarioKey: snapshot.scenarioKey });
  const txSeries = seriesFor("db.tx_failures", { from, to, bucketMinutes: range.bucketMinutes, seed: snapshot.seed, customerId, scenarioKey: snapshot.scenarioKey });
  const deadlockSeries = seriesFor("db.deadlocks", { from, to, bucketMinutes: range.bucketMinutes, seed: snapshot.seed, customerId, scenarioKey: snapshot.scenarioKey });
  const latencySeries = seriesFor("db.latency.p95", { from, to, bucketMinutes: range.bucketMinutes, seed: snapshot.seed, customerId, scenarioKey: snapshot.scenarioKey });

  const connectivity = querySeries.map((point, index) => {
    const bucketErrors = errorSeries[index]?.value ?? 0;
    const rate = point.value > 0 ? Math.max(0, 100 - (bucketErrors / point.value) * 100) : null;
    return { t: point.t, connectivity: rate === null ? 0 : Math.round(rate * 100) / 100, errors: Math.round(bucketErrors) };
  });

  const errorMix = errorSeries.map((point, index) => ({
    t: point.t,
    failed: Math.round(point.value),
    transactions: Math.round(txSeries[index]?.value ?? 0),
    deadlocks: Math.round(deadlockSeries[index]?.value ?? 0),
  }));

  const engineMix = distribution(
    [
      { key: DB_ENGINE.REMOTE_SQLSERVER, count: allInstances.filter((instance) => instance.engine === DB_ENGINE.REMOTE_SQLSERVER).length },
      { key: DB_ENGINE.CORE_SQLSERVER, count: cores.length },
      { key: DB_ENGINE.MOBILE_SQLITE, count: scopedDevices.length },
    ],
    (key) => DB_ENGINE_LABEL[key],
    (key) => ENGINE_COLORS[key] ?? CHART_COLORS.slate,
  );

  const migrationMix = distribution(
    countBy(allInstances, "migrationStatus").concat(sqlite.devices > 0 ? [{ key: MIGRATION_STATUS.FAILED, count: sqlite.failed }, { key: MIGRATION_STATUS.PENDING, count: sqlite.pending }] : []),
    (key) => MIGRATION_STATUS_LABEL[key] ?? key,
    (key) => MIGRATION_COLORS[key] ?? CHART_COLORS.slate,
  );

  const list = queryList(allInstances, {
    filters: [
      filters.engine ? (row) => row.engine === filters.engine : null,
      filters.state ? (row) => row.state === filters.state : null,
      filters.migration ? (row) => row.migrationStatus === filters.migration : null,
      filters.connectivity === "connected" ? (row) => row.connected : null,
      filters.connectivity === "disconnected" ? (row) => !row.connected : null,
    ].filter(Boolean),
    search: filters.search ?? "",
    searchFields: ["name", "customerId", "id"],
    sort,
    page,
    pageSize,
  });

  const kpis = [
    {
      id: "availability",
      label: "Database availability",
      value: allInstances.length > 0 ? round((connected / allInstances.length) * 100, 1) : null,
      display: allInstances.length > 0 ? formatPercent((connected / allInstances.length) * 100, 1) : "No instances",
      context: `${connected} of ${allInstances.length} instances connected`,
      state: telemetry.stale ? HEALTH.UNKNOWN : connected === allInstances.length ? HEALTH.HEALTHY : connected === 0 ? HEALTH.UNREACHABLE : HEALTH.DEGRADED,
      tooltip: "Connected instances divided by monitored instances. Stale telemetry reports unknown.",
    },
    { id: "last_check", label: "Last connectivity check", value: lastCheckAt, display: lastCheckAt ? `${Math.round((snapshot.clock - lastCheckAt) / 1_000)}s ago` : "Never", context: lastSuccessAt ? `Last success ${Math.round((snapshot.clock - lastSuccessAt) / 60_000)}m ago` : "No success recorded", tooltip: "Most recent connectivity probe across the selected databases." },
    { id: "size", label: "Database size", value: allInstances.reduce((sum, instance) => sum + instance.sizeGb, 0) + sqlite.totalSizeMb / 1024, display: `${formatNumber(round(allInstances.reduce((sum, instance) => sum + instance.sizeGb, 0) + sqlite.totalSizeMb / 1024, 1))} GB`, context: `${formatNumber(sqlite.totalSizeMb)} MB on devices`, tooltip: "Allocated data size per engine. Core sizes are an extension and may be absent." },
    { id: "latency", label: "Query latency P95", value: queryP95, display: `${formatNumber(queryP95)} ms`, context: `${formatNumber(Math.round(queries))} queries`, state: queryP95 > 700 ? HEALTH.UNHEALTHY : queryP95 > 300 ? HEALTH.DEGRADED : HEALTH.HEALTHY, tooltip: "95th percentile statement duration from raw samples." },
    { id: "failed", label: "Failed operations", value: errors, display: formatNumber(errors), context: `${formatPercent(ratePercent(errors, queries) ?? 0, 2)} of queries`, state: (ratePercent(errors, queries) ?? 0) > 3 ? HEALTH.UNHEALTHY : HEALTH.HEALTHY, tooltip: "Statements that returned an error." },
    { id: "tx", label: "Failed transactions", value: txFailures, display: formatNumber(txFailures), context: "Rolled back after an error", tooltip: "Transactions rolled back after an error. An extension on Core databases." },
    { id: "deadlocks", label: "Deadlocks", value: deadlocks, display: formatNumber(deadlocks), context: remote?.engine === DB_ENGINE.REMOTE_SQLSERVER ? "Remote engine only" : "Remote engine only", tooltip: "Deadlock events reported by the remote engine. Core databases do not expose this metric." },
    { id: "migrations", label: "Migrations", value: pendingMigrations, display: pendingMigrations === 0 ? "Current" : `${pendingMigrations} pending`, context: failedMigrations > 0 ? `${failedMigrations} failed` : "No failures", state: failedMigrations > 0 ? HEALTH.UNHEALTHY : pendingMigrations > 0 ? HEALTH.DEGRADED : HEALTH.HEALTHY, tooltip: "Schema migration state across databases and devices." },
    { id: "storage", label: "Storage used", value: storagePct, display: formatPercent(storagePct, 0), context: "Provisioned storage", state: storagePct > 90 ? HEALTH.UNHEALTHY : storagePct > 75 ? HEALTH.DEGRADED : HEALTH.HEALTHY, tooltip: "Used storage divided by provisioned storage on the remote engine." },
    { id: "cores", label: "Core databases", value: cores.length, display: formatNumber(cores.length), context: `${cores.filter((instance) => instance.connected).length} connected`, tooltip: "Customer-side SQL Server databases reached through each clinic's Windows service." },
  ];

  return {
    generatedAt: snapshot.clock,
    simulated: snapshot.simulated,
    range: { key: range.key, label: range.label, from, to, bucketMinutes: range.bucketMinutes },
    scope: { customerId, customerName: customerId ? snapshot.customers.find((customer) => customer.id === customerId)?.name ?? null : null },
    telemetry,
    kpis,
    summary: {
      availability: allInstances.length > 0 ? round((connected / allInstances.length) * 100, 1) : null,
      connected,
      total: allInstances.length,
      lastCheckAt,
      lastSuccessAt,
      queries: Math.round(queries),
      errors,
      txFailures,
      deadlocks,
      queryP95,
      storagePct,
      pendingMigrations,
      failedMigrations,
      sizeGb: round(allInstances.reduce((sum, instance) => sum + instance.sizeGb, 0), 1),
    },
    charts: { connectivity, errors: errorMix, latency: latencySeries.map((point) => ({ t: point.t, p95: Math.round(point.value) })), engineMix, migrationMix },
    instances: list,
    all: allInstances,
    remote,
    cores,
    mobile: sqlite,
    support: {
      remote: supportMatrix(DB_ENGINE.REMOTE_SQLSERVER),
      core: supportMatrix(DB_ENGINE.CORE_SQLSERVER),
      mobile: supportMatrix(DB_ENGINE.MOBILE_SQLITE),
    },
    facets: {
      engines: Object.values(DB_ENGINE).map((engine) => ({ value: engine, label: DB_ENGINE_LABEL[engine] })),
      states: [HEALTH.HEALTHY, HEALTH.DEGRADED, HEALTH.UNHEALTHY, HEALTH.UNREACHABLE, HEALTH.UNKNOWN].map((state) => ({ value: state, label: state })),
      migrations: Object.values(MIGRATION_STATUS).map((status) => ({ value: status, label: MIGRATION_STATUS_LABEL[status] })),
    },
  };
}

/** One database: recent operations, connectivity, migrations and unsupported metrics. */
export function buildDatabaseDetail(snapshot, instanceId, { rangeKey, realNow = Date.now() } = {}) {
  const instance = snapshot.dbInstances.find((item) => item.id === instanceId);
  if (!instance) return null;
  const range = getRange(rangeKey);
  const { from, to } = windowFor(range, snapshot.clock);
  const samples = snapshot.dbSamples.filter((sample) => sample.instanceId === instanceId && sample.occurredAt >= from).slice(0, 40);
  const durations = samples.filter((sample) => sample.succeeded).map((sample) => sample.durationMs);
  const latency = summariseSamples(durations);
  const failures = samples.filter((sample) => !sample.succeeded);
  const health = instanceState(instance, { stale: false, now: snapshot.clock });

  const buckets = new Map();
  const step = range.bucketMinutes * 60_000;
  for (const sample of samples) {
    const t = Math.floor(sample.occurredAt / step) * step;
    const entry = buckets.get(t) ?? { t, total: 0, failed: 0, duration: 0, succeeded: 0 };
    entry.total += 1;
    if (!sample.succeeded) entry.failed += 1;
    else {
      entry.succeeded += 1;
      entry.duration += sample.durationMs;
    }
    buckets.set(t, entry);
  }
  const history = [...buckets.values()]
    .sort((a, b) => a.t - b.t)
    .map((entry) => ({ t: entry.t, operations: entry.total, failed: entry.failed, avg: Math.round(entry.duration / Math.max(1, entry.succeeded)) }));

  const relatedSync = snapshot.syncExecutions.filter((execution) => execution.customerId === instance.customerId).slice(0, 10);

  return {
    instance,
    health,
    samples,
    failures,
    latency,
    history,
    support: supportMatrix(instance.engine),
    unsupported: supportMatrix(instance.engine).filter((entry) => !entry.available),
    relatedSync,
    window: { from, to, bucketMinutes: range.bucketMinutes },
  };
}