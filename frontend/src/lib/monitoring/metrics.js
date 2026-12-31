import { hashString, hash01, smoothNoise } from "./random.js";

/**
 * Metric definitions and the deterministic series generator.
 *
 * A metric value is a pure function of (metric, timestamp, seed, customer,
 * scenario): daily and weekly shapes give realistic traffic curves, smooth
 * noise gives organic variation, and occasional deterministic spikes keep the
 * tail latency honest. Nothing is stored, so any time range can be rebuilt
 * identically by any surface.
 */
export const METRIC_DEFS = {
  "api.requests": { base: 780, daily: 0.32, weekly: 0.12, noise: 0.16, aggregation: "sum", unit: "requests" },
  "api.errors": { base: 3.2, daily: 0.3, weekly: 0.1, noise: 0.85, aggregation: "sum", unit: "requests", min: 0 },
  "api.latency.p50": { base: 112, daily: 0.08, weekly: 0.04, noise: 0.1, aggregation: "avg", unit: "ms" },
  "api.latency.p95": { base: 326, daily: 0.12, weekly: 0.05, noise: 0.16, aggregation: "avg", unit: "ms" },
  "api.latency.p99": { base: 708, daily: 0.16, weekly: 0.06, noise: 0.22, aggregation: "avg", unit: "ms" },

  "sync.success": { base: 176, daily: 0.22, weekly: 0.1, noise: 0.18, aggregation: "sum", unit: "executions" },
  "sync.failed": { base: 2.1, daily: 0.25, weekly: 0.08, noise: 0.8, aggregation: "sum", unit: "executions", min: 0 },
  "sync.partial": { base: 1.2, daily: 0.2, weekly: 0.06, noise: 0.7, aggregation: "sum", unit: "executions", min: 0 },
  "sync.records": { base: 2380, daily: 0.26, weekly: 0.12, noise: 0.2, aggregation: "sum", unit: "records" },
  "sync.core_push": { base: 62, daily: 0.24, weekly: 0.1, noise: 0.2, aggregation: "sum", unit: "executions" },
  "sync.core_pull": { base: 54, daily: 0.22, weekly: 0.1, noise: 0.2, aggregation: "sum", unit: "executions" },
  "sync.mobile_push": { base: 74, daily: 0.3, weekly: 0.12, noise: 0.22, aggregation: "sum", unit: "executions" },
  "sync.mobile_pull": { base: 68, daily: 0.28, weekly: 0.12, noise: 0.22, aggregation: "sum", unit: "executions" },
  "sync.core_ack": { base: 46, daily: 0.2, weekly: 0.08, noise: 0.18, aggregation: "sum", unit: "executions" },
  "sync.duration.p50": { base: 640, daily: 0.1, weekly: 0.04, noise: 0.14, aggregation: "avg", unit: "ms" },
  "sync.duration.p95": { base: 2180, daily: 0.14, weekly: 0.06, noise: 0.2, aggregation: "avg", unit: "ms" },
  "sync.retries": { base: 4.2, daily: 0.24, weekly: 0.08, noise: 0.75, aggregation: "sum", unit: "retries", min: 0 },
  "sync.conflicts": { base: 1.6, daily: 0.2, weekly: 0.06, noise: 0.8, aggregation: "sum", unit: "conflicts", min: 0 },
  "sync.records.created": { base: 860, daily: 0.26, weekly: 0.12, noise: 0.2, aggregation: "sum", unit: "records" },
  "sync.records.updated": { base: 1180, daily: 0.26, weekly: 0.12, noise: 0.2, aggregation: "sum", unit: "records" },
  "sync.records.deleted": { base: 120, daily: 0.22, weekly: 0.08, noise: 0.5, aggregation: "sum", unit: "records", min: 0 },
  "sync.records.failed": { base: 26, daily: 0.24, weekly: 0.08, noise: 0.8, aggregation: "sum", unit: "records", min: 0 },

  "auth.success": { base: 122, daily: 0.34, weekly: 0.1, noise: 0.2, aggregation: "sum", unit: "events" },
  "auth.failure": { base: 4.2, daily: 0.3, weekly: 0.08, noise: 0.85, aggregation: "sum", unit: "events", min: 0 },
  "auth.login.success": { base: 88, daily: 0.34, weekly: 0.1, noise: 0.2, aggregation: "sum", unit: "events" },
  "auth.login.failure": { base: 3.1, daily: 0.3, weekly: 0.08, noise: 0.85, aggregation: "sum", unit: "events", min: 0 },
  "auth.refresh.failure": { base: 0.9, daily: 0.24, weekly: 0.06, noise: 0.9, aggregation: "sum", unit: "events", min: 0 },
  "auth.token_reuse": { base: 0.05, daily: 0.1, weekly: 0.04, noise: 1, aggregation: "sum", unit: "events", min: 0 },
  "auth.lockout": { base: 0.18, daily: 0.2, weekly: 0.06, noise: 0.95, aggregation: "sum", unit: "events", min: 0 },
  "auth.denied": { base: 0.6, daily: 0.22, weekly: 0.06, noise: 0.9, aggregation: "sum", unit: "events", min: 0 },

  "db.queries": { base: 1420, daily: 0.3, weekly: 0.1, noise: 0.14, aggregation: "sum", unit: "queries" },
  "db.errors": { base: 1.4, daily: 0.28, weekly: 0.08, noise: 0.9, aggregation: "sum", unit: "queries", min: 0 },
  "db.latency.p95": { base: 142, daily: 0.1, weekly: 0.04, noise: 0.18, aggregation: "avg", unit: "ms" },
  "service.failures": { base: 0.5, daily: 0.2, weekly: 0.05, noise: 0.9, aggregation: "sum", unit: "events", min: 0 },

  "outbox.remote.pending": { base: 210, daily: 0.18, weekly: 0.06, noise: 0.22, aggregation: "avg", unit: "records" },
  "outbox.core.pending": { base: 96, daily: 0.16, weekly: 0.06, noise: 0.24, aggregation: "avg", unit: "records" },
  "outbox.completed": { base: 640, daily: 0.28, weekly: 0.1, noise: 0.2, aggregation: "sum", unit: "records" },
  "outbox.stuck": { base: 0.4, daily: 0.1, weekly: 0.04, noise: 0.9, aggregation: "avg", unit: "records", min: 0 },

  // Phase 2 — backend API, runtime, databases, mobile, devices, licensing
  "api.client_errors": { base: 2.4, daily: 0.3, weekly: 0.1, noise: 0.85, aggregation: "sum", unit: "requests", min: 0 },
  "api.server_errors": { base: 0.7, daily: 0.28, weekly: 0.08, noise: 0.95, aggregation: "sum", unit: "requests", min: 0 },
  "api.rate_limited": { base: 0.5, daily: 0.2, weekly: 0.06, noise: 0.9, aggregation: "sum", unit: "requests", min: 0 },
  "api.timeouts": { base: 0.4, daily: 0.24, weekly: 0.08, noise: 0.95, aggregation: "sum", unit: "requests", min: 0 },
  "api.bytes.in": { base: 5_200_000, daily: 0.3, weekly: 0.1, noise: 0.16, aggregation: "sum", unit: "bytes" },
  "api.bytes.out": { base: 21_400_000, daily: 0.3, weekly: 0.1, noise: 0.16, aggregation: "sum", unit: "bytes" },
  "api.concurrent": { base: 46, daily: 0.28, weekly: 0.1, noise: 0.2, aggregation: "avg", unit: "requests" },

  "backend.cpu": { base: 34, daily: 0.24, weekly: 0.1, noise: 0.22, aggregation: "avg", unit: "%" },
  "backend.memory": { base: 780, daily: 0.12, weekly: 0.06, noise: 0.14, aggregation: "avg", unit: "MB" },
  "backend.heap": { base: 418, daily: 0.14, weekly: 0.06, noise: 0.16, aggregation: "avg", unit: "MB" },
  "backend.gc": { base: 7.4, daily: 0.12, weekly: 0.05, noise: 0.3, aggregation: "avg", unit: "ms" },
  "backend.threadpool": { base: 28, daily: 0.22, weekly: 0.08, noise: 0.26, aggregation: "avg", unit: "%" },

  "db.connections": { base: 84, daily: 0.26, weekly: 0.1, noise: 0.2, aggregation: "avg", unit: "connections" },
  "db.pool": { base: 38, daily: 0.24, weekly: 0.1, noise: 0.24, aggregation: "avg", unit: "%" },
  "db.tx_failures": { base: 0.6, daily: 0.24, weekly: 0.08, noise: 0.95, aggregation: "sum", unit: "transactions", min: 0 },
  "db.deadlocks": { base: 0.15, daily: 0.2, weekly: 0.06, noise: 0.95, aggregation: "sum", unit: "deadlocks", min: 0 },
  "db.long_queries": { base: 1.1, daily: 0.2, weekly: 0.08, noise: 0.85, aggregation: "avg", unit: "queries", min: 0 },
  "db.size.gb": { base: 42, daily: 0.02, weekly: 0.01, noise: 0.04, aggregation: "avg", unit: "GB" },
  "db.storage": { base: 61, daily: 0.03, weekly: 0.01, noise: 0.05, aggregation: "avg", unit: "%" },

  "mobile.launches": { base: 980, daily: 0.34, weekly: 0.12, noise: 0.2, aggregation: "sum", unit: "launches" },
  "mobile.dau": { base: 210, daily: 0.26, weekly: 0.1, noise: 0.14, aggregation: "avg", unit: "devices" },
  "mobile.errors": { base: 6.4, daily: 0.24, weekly: 0.08, noise: 0.85, aggregation: "sum", unit: "errors", min: 0 },
  "mobile.timeouts": { base: 3.1, daily: 0.26, weekly: 0.08, noise: 0.9, aggregation: "sum", unit: "requests", min: 0 },
  "mobile.startup.p50": { base: 1420, daily: 0.1, weekly: 0.04, noise: 0.12, aggregation: "avg", unit: "ms" },
  "mobile.startup.p95": { base: 3860, daily: 0.12, weekly: 0.05, noise: 0.16, aggregation: "avg", unit: "ms" },
  "mobile.sync.success": { base: 320, daily: 0.3, weekly: 0.1, noise: 0.18, aggregation: "sum", unit: "executions" },

  "device.reporting": { base: 118, daily: 0.28, weekly: 0.1, noise: 0.1, aggregation: "avg", unit: "devices" },
  "license.validations": { base: 12, daily: 0.24, weekly: 0.08, noise: 0.3, aggregation: "sum", unit: "evaluations" },
  "license.failures": { base: 0.3, daily: 0.2, weekly: 0.06, noise: 0.95, aggregation: "sum", unit: "evaluations", min: 0 },
};

/** Multipliers applied on top of the baseline while a scenario is active. */
export const SCENARIO_FACTORS = {
  api_outage: {
    "api.requests": 0.62,
    "api.errors": 15,
    "api.latency.p50": 2.1,
    "api.latency.p95": 3.6,
    "api.latency.p99": 3.2,
    "auth.success": 0.82,
    "db.queries": 0.7,
  },
  database_unreachable: {
    "api.errors": 9,
    "api.requests": 0.78,
    "api.latency.p95": 2.8,
    "api.latency.p99": 3.4,
    "db.queries": 0.12,
    "db.errors": 22,
    "db.latency.p95": 4.2,
    "sync.success": 0.34,
    "sync.failed": 6.5,
    "sync.records": 0.3,
    "sync.core_push": 0.2,
    "sync.core_pull": 0.15,
    "sync.core_ack": 0.25,
    "outbox.remote.pending": 2.4,
    "outbox.core.pending": 3.1,
  },
  sync_backlog: {
    "sync.success": 0.82,
    "sync.failed": 5.4,
    "sync.records": 1.65,
    "sync.retries": 4.2,
    "service.failures": 3,
    "outbox.remote.pending": 4.2,
    "outbox.core.pending": 3.4,
    "outbox.completed": 0.55,
  },
  stuck_batch: {
    "sync.failed": 2.2,
    "sync.duration.p95": 2.6,
    "sync.retries": 2.4,
    "outbox.remote.pending": 2.1,
    "outbox.stuck": 18,
  },
  partial_sync_failure: {
    "sync.partial": 9,
    "sync.failed": 1.6,
    "sync.conflicts": 6.5,
    "sync.records.failed": 5.4,
  },
  repeated_sync_failure: {
    "sync.failed": 7.2,
    "sync.success": 0.72,
    "sync.retries": 5.6,
    "outbox.remote.pending": 2.8,
  },
  license_failure: {
    "sync.success": 0.55,
    "sync.failed": 2.4,
    "outbox.core.pending": 2.2,
    "auth.denied": 5,
  },
  delayed_sync: {
    "sync.success": 0.9,
    "sync.duration.p95": 1.9,
    "outbox.remote.pending": 2.6,
    "outbox.completed": 0.7,
  },
  service_fleet_failure: {
    "sync.success": 0.42,
    "sync.failed": 3.8,
    "sync.records": 0.45,
    "service.failures": 14,
    "api.requests": 0.88,
    "outbox.remote.pending": 3.2,
  },
  auth_attack: {
    "auth.failure": 12,
    "auth.login.failure": 14,
    "auth.refresh.failure": 9,
    "auth.success": 0.9,
    "auth.login.success": 0.86,
    "api.errors": 1.9,
  },
  token_reuse: {
    "auth.token_reuse": 24,
    "auth.refresh.failure": 6,
    "auth.failure": 3.2,
    "auth.success": 0.92,
  },
  account_lockout: {
    "auth.lockout": 16,
    "auth.login.failure": 7,
    "auth.failure": 5.4,
  },
  multi_clinic_issue: {
    "api.errors": 4.5,
    "sync.failed": 3.4,
    "sync.success": 0.8,
    "auth.failure": 2.6,
    "outbox.remote.pending": 2.2,
    "service.failures": 4,
  },
  stale_telemetry: {
    "sync.success": 0.6,
    "sync.failed": 1.8,
    "api.requests": 0.86,
    "outbox.remote.pending": 1.8,
  },

  // Phase 2 — backend API
  api_volume_spike: {
    "api.requests": 2.9,
    "api.concurrent": 2.6,
    "api.bytes.in": 2.6,
    "api.bytes.out": 2.6,
    "api.latency.p95": 1.5,
    "backend.cpu": 1.7,
  },
  api_latency_spike: {
    "api.latency.p50": 3.1,
    "api.latency.p95": 4.2,
    "api.latency.p99": 3.6,
    "api.timeouts": 7,
    "api.requests": 0.92,
    "backend.threadpool": 1.8,
  },
  http_500_spike: {
    "api.server_errors": 26,
    "api.errors": 9,
    "api.latency.p95": 1.5,
    "backend.cpu": 1.2,
  },
  http_429_spike: {
    "api.rate_limited": 42,
    "api.client_errors": 3.2,
    "api.requests": 0.84,
  },
  backend_outage: {
    "api.requests": 0.05,
    "api.errors": 40,
    "api.server_errors": 40,
    "api.concurrent": 0.2,
    "api.bytes.in": 0.1,
    "api.bytes.out": 0.1,
    "backend.cpu": 0.35,
    "backend.threadpool": 0.2,
    "auth.success": 0.2,
    "sync.success": 0.2,
    "sync.failed": 8,
  },
  backend_process_restart: {
    "api.requests": 0.62,
    "api.errors": 6,
    "api.server_errors": 5,
    "backend.cpu": 1.9,
    "backend.memory": 0.55,
    "backend.heap": 0.5,
  },
  backend_memory_pressure: {
    "backend.memory": 2.1,
    "backend.heap": 2.5,
    "backend.gc": 3.6,
    "api.latency.p95": 1.6,
    "api.timeouts": 2.4,
  },
  thread_pool_saturation: {
    "backend.threadpool": 3.3,
    "api.concurrent": 4.6,
    "api.latency.p95": 2.8,
    "api.timeouts": 5,
  },

  // Phase 2 — databases
  remote_db_connectivity_failure: {
    "db.queries": 0.08,
    "db.errors": 24,
    "db.connections": 0.1,
    "db.pool": 0.05,
    "db.latency.p95": 5.2,
    "api.errors": 12,
    "api.server_errors": 14,
    "sync.success": 0.28,
    "sync.failed": 7.5,
    "outbox.remote.pending": 2.6,
    "outbox.core.pending": 3.2,
  },
  db_slow_queries: {
    "db.latency.p95": 5.6,
    "db.long_queries": 12,
    "api.latency.p95": 1.9,
    "sync.duration.p95": 2.3,
  },
  db_transaction_failures: {
    "db.tx_failures": 18,
    "db.errors": 7,
    "api.server_errors": 4.2,
    "sync.failed": 2.2,
  },
  db_deadlocks: {
    "db.deadlocks": 22,
    "db.errors": 3.2,
    "db.long_queries": 4,
    "sync.retries": 2.6,
  },
  core_db_connectivity_failure: {
    "sync.success": 0.28,
    "sync.failed": 7.5,
    "sync.records": 0.35,
    "outbox.core.pending": 3.6,
    "db.tx_failures": 6,
    "api.errors": 3.4,
  },

  // Phase 2 — mobile and devices
  mobile_network_timeouts: {
    "mobile.timeouts": 18,
    "mobile.errors": 4,
    "api.requests": 0.82,
    "mobile.sync.success": 0.6,
  },
  mobile_js_errors: {
    "mobile.errors": 24,
    "mobile.launches": 1.05,
  },
  mobile_migration_failure: {
    "mobile.errors": 9,
    "mobile.startup.p95": 1.7,
  },
  mobile_slow_startup: {
    "mobile.startup.p50": 2.3,
    "mobile.startup.p95": 2.7,
  },
  mobile_version_errors: {
    "mobile.errors": 13,
  },
  mobile_outdated_versions: {
    "mobile.launches": 0.9,
    "mobile.errors": 2.4,
  },
  device_lockout: {
    "auth.lockout": 12,
    "mobile.launches": 0.85,
    "auth.login.failure": 4,
  },
  licensing_validation_failure: {
    "license.failures": 22,
    "license.validations": 1.2,
    "sync.failed": 2.6,
    "outbox.core.pending": 2.1,
  },
  missing_telemetry: {
    "api.requests": 0.7,
    "mobile.launches": 0.5,
    "mobile.dau": 0.6,
    "device.reporting": 0.4,
    "license.validations": 0.2,
  },
  concurrent_component_failures: {
    "api.errors": 14,
    "api.server_errors": 16,
    "db.errors": 12,
    "db.tx_failures": 8,
    "sync.failed": 6,
    "mobile.errors": 10,
    "mobile.timeouts": 6,
    "license.failures": 6,
    "outbox.remote.pending": 2.4,
  },
};

const MINUTE = 60_000;
const HOUR = 3_600_000;

export function metricValue(metricKey, timestamp, { seed = 20260101, customerId = null, scenarioKey = null } = {}) {
  const definition = METRIC_DEFS[metricKey];
  if (!definition) return 0;

  const hourOfDay = ((timestamp / HOUR) % 24 + 24) % 24;
  const dayOfWeek = new Date(timestamp).getUTCDay();
  const dailyShape = 1 + definition.daily * Math.sin(((hourOfDay - 9) / 24) * Math.PI * 2);
  const weeklyShape = 1 + (definition.weekly ?? 0) * (dayOfWeek === 0 || dayOfWeek === 6 ? -1 : 0.35);

  const metricSeed = seed ^ hashString(metricKey) ^ (customerId ? hashString(customerId) : 0);
  const minutes = timestamp / MINUTE;
  const wobble = 0.84 + smoothNoise(metricSeed, minutes / 7) * 0.32;
  const spike = hash01(metricSeed, Math.floor(minutes)) > 0.987 ? 1.85 : 1;

  const scenarioFactor = scenarioKey ? SCENARIO_FACTORS[scenarioKey]?.[metricKey] ?? 1 : 1;
  const scopeFactor = customerId ? 0.14 : 1;

  let value = definition.base * dailyShape * weeklyShape * wobble * spike * scenarioFactor * scopeFactor;
  if (definition.min !== undefined) value = Math.max(definition.min, value);
  return value;
}

/**
 * Build a bucketed series for a metric.
 * @returns {{t: number, value: number}[]}
 */
export function seriesFor(metricKey, { from, to, bucketMinutes = 15, seed = 20260101, customerId = null, scenarioKey = null }) {
  const definition = METRIC_DEFS[metricKey];
  if (!definition) return [];
  const step = bucketMinutes * MINUTE;
  const start = Math.floor(from / step) * step;
  const samples = bucketMinutes >= 120 ? 3 : 2;
  const points = [];

  for (let t = start; t <= to; t += step) {
    let total = 0;
    for (let index = 0; index < samples; index += 1) {
      const sampleAt = t + ((index + 0.5) * step) / samples;
      total += metricValue(metricKey, sampleAt, { seed, customerId, scenarioKey });
    }
    const average = total / samples;
    const value = definition.aggregation === "sum" ? average * bucketMinutes : average;
    points.push({ t, value: Math.round(value * 100) / 100 });
  }

  return points;
}

export function sumSeries(points) {
  return points.reduce((sum, point) => sum + point.value, 0);
}

export function averageSeries(points) {
  if (points.length === 0) return 0;
  return sumSeries(points) / points.length;
}

export function maxSeries(points) {
  return points.reduce((max, point) => Math.max(max, point.value), 0);
}

/** Percentile-style summary of a set of numbers (used for execution durations). */
export function percentile(values, ratio) {
  if (!values || values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const index = Math.min(sorted.length - 1, Math.max(0, Math.ceil(ratio * sorted.length) - 1));
  return sorted[index];
}

/** Sum of a metric over an explicit window (used for counters and deltas). */
export function totalFor(metricKey, { from, to, seed, customerId, scenarioKey }) {
  return sumSeries(seriesFor(metricKey, { from, to, bucketMinutes: 5, seed, customerId, scenarioKey }));
}