import { TELEMETRY_SOURCE, TIME_RANGES } from "./contracts.js";

/**
 * Shared metric definitions.
 *
 * One entry per number the console displays, so a figure means the same thing
 * on every surface and a future collector knows exactly what to emit. Nothing
 * here computes a value: the views do, and they must match these definitions.
 *
 * availability:
 *   available  — the originating system already reports it
 *   derived    — computed here from reported fields
 *   instrument — requires new production instrumentation before it can be real
 */

const ALL_RANGES = TIME_RANGES.map((range) => range.key);

function def(key, name, unit, source, aggregation, extra = {}) {
  return {
    key,
    name,
    unit,
    source,
    aggregation,
    ranges: ALL_RANGES,
    filters: ["range", "clinic"],
    intervalSeconds: 60,
    availability: source === TELEMETRY_SOURCE.SOURCE ? "available" : source === TELEMETRY_SOURCE.DERIVED ? "derived" : "instrument",
    instrumentation: source === TELEMETRY_SOURCE.EXTENSION ? "Requires new production instrumentation." : null,
    privacy: "Operational metadata only: counts, durations and identifiers. No payloads, credentials or patient data.",
    ...extra,
  };
}

export const METRIC_DEFINITIONS = [
  // --- Backend API -----------------------------------------------------------
  def("api.availability", "API availability", "%", TELEMETRY_SOURCE.DERIVED, "avg", {
    description: "Share of the window in which the API answered requests. Numerator: minutes with at least one successful response. Denominator: minutes with an observation.",
    numerator: "minutes with a successful response",
    denominator: "minutes with any observation",
    filters: ["range"],
  }),
  def("api.requests", "Total requests", "requests", TELEMETRY_SOURCE.EXTENSION, "sum", {
    description: "Requests observed by the middleware pipeline. Summed over the window.",
    instrumentation: "Middleware request instrumentation is the future integration point.",
  }),
  def("api.rps", "Requests per second", "req/s", TELEMETRY_SOURCE.DERIVED, "avg", {
    description: "Requests divided by the seconds in the window. Derived from api.requests, never stored.",
  }),
  def("api.success_rate", "Successful request rate", "%", TELEMETRY_SOURCE.DERIVED, "avg", {
    description: "2xx responses divided by all responses. 3xx is counted separately and is not a failure.",
    numerator: "2xx responses",
    denominator: "all responses",
  }),
  def("api.client_error_rate", "Client error rate", "%", TELEMETRY_SOURCE.DERIVED, "avg", {
    description: "4xx responses other than 401, 403 and 429, divided by all responses.",
  }),
  def("api.server_error_rate", "Server error rate", "%", TELEMETRY_SOURCE.DERIVED, "avg", {
    description: "5xx responses divided by all responses. The only class counted as a backend failure.",
  }),
  def("api.latency.p50", "Response time P50", "ms", TELEMETRY_SOURCE.EXTENSION, "avg", {
    description: "Median response duration, from raw request samples per endpoint.",
  }),
  def("api.latency.p95", "Response time P95", "ms", TELEMETRY_SOURCE.EXTENSION, "avg", {
    description: "95th percentile response duration, from raw request samples. Never averaged from endpoint percentiles.",
  }),
  def("api.latency.p99", "Response time P99", "ms", TELEMETRY_SOURCE.EXTENSION, "avg", {
    description: "99th percentile response duration, from raw request samples.",
  }),
  def("api.concurrent", "Concurrent requests", "requests", TELEMETRY_SOURCE.EXTENSION, "avg", {
    description: "Requests in flight at the sample instant, averaged over the window.",
  }),
  def("api.rate_limited", "Rate-limited requests", "requests", TELEMETRY_SOURCE.DERIVED, "sum", {
    description: "429 responses. Counted separately from client and server errors.",
  }),
  def("api.exceptions", "Unhandled exceptions", "exceptions", TELEMETRY_SOURCE.EXTENSION, "sum", {
    description: "Exceptions that reached the pipeline's terminal handler.",
  }),
  def("api.bytes.in", "Request volume", "bytes", TELEMETRY_SOURCE.EXTENSION, "sum", {
    description: "Bytes received in request bodies, excluding headers.",
  }),
  def("api.bytes.out", "Response volume", "bytes", TELEMETRY_SOURCE.EXTENSION, "sum", {
    description: "Bytes written in response bodies, excluding headers.",
  }),
  def("backend.cpu", "CPU utilisation", "%", TELEMETRY_SOURCE.EXTENSION, "avg", {
    description: "Process CPU utilisation of the backend host.",
  }),
  def("backend.memory", "Process memory", "MB", TELEMETRY_SOURCE.EXTENSION, "avg", {
    description: "Working set of the backend process.",
  }),
  def("backend.heap", "Managed heap", "MB", TELEMETRY_SOURCE.EXTENSION, "avg", {
    description: "Managed heap size reported by the runtime.",
  }),
  def("backend.gc", "GC pause time", "ms", TELEMETRY_SOURCE.EXTENSION, "avg", {
    description: "Mean garbage collection pause per collection.",
  }),
  def("backend.threadpool", "Thread pool utilisation", "%", TELEMETRY_SOURCE.EXTENSION, "avg", {
    description: "Busy worker threads divided by the pool's minimum thread count.",
  }),

  // --- Databases -------------------------------------------------------------
  def("db.query_latency", "Query latency P95", "ms", TELEMETRY_SOURCE.SOURCE, "avg", {
    description: "95th percentile statement duration reported by the database engine.",
    filters: ["range", "clinic", "engine"],
  }),
  def("db.failed_operations", "Failed database operations", "operations", TELEMETRY_SOURCE.SOURCE, "sum", {
    description: "Statements that returned an error, excluding deadlock retries that succeeded.",
  }),
  def("db.tx_failures", "Failed transactions", "transactions", TELEMETRY_SOURCE.EXTENSION, "sum", {
    description: "Transactions rolled back after an error.",
  }),
  def("db.deadlocks", "Deadlocks", "deadlocks", TELEMETRY_SOURCE.SOURCE, "sum", {
    description: "Deadlock events reported by the remote engine. Unavailable on Core databases.",
  }),
  def("db.connections", "Active connections", "connections", TELEMETRY_SOURCE.SOURCE, "avg", {
    description: "Connections open at the sample instant.",
  }),
  def("db.pool", "Connection pool utilisation", "%", TELEMETRY_SOURCE.SOURCE, "avg", {
    description: "In-use connections divided by the pool maximum.",
  }),
  def("db.size", "Database size", "GB", TELEMETRY_SOURCE.SOURCE, "avg", {
    description: "Allocated data size. Reported for the remote database; an extension on Core databases.",
  }),
  def("db.storage", "Storage availability", "%", TELEMETRY_SOURCE.SOURCE, "avg", {
    description: "Used storage divided by provisioned storage.",
  }),
  def("db.long_queries", "Long-running queries", "queries", TELEMETRY_SOURCE.SOURCE, "avg", {
    description: "Statements running longer than the configured threshold at the sample instant.",
  }),

  // --- Mobile application ----------------------------------------------------
  def("mobile.launches", "Application launches", "launches", TELEMETRY_SOURCE.EXTENSION, "sum", {
    description: "Cold and warm launches reported by the application.",
  }),
  def("mobile.dau", "Daily active users", "devices", TELEMETRY_SOURCE.DERIVED, "avg", {
    description: "Distinct devices reporting activity in a rolling 24 hours. Registered devices are not active devices.",
  }),
  def("mobile.errors", "Runtime errors", "errors", TELEMETRY_SOURCE.EXTENSION, "sum", {
    description: "Sanitized runtime errors and unhandled rejections, grouped by fingerprint.",
  }),
  def("mobile.timeouts", "Request timeouts", "requests", TELEMETRY_SOURCE.EXTENSION, "sum", {
    description: "Client requests that exceeded the configured timeout.",
  }),
  def("mobile.startup.p50", "Cold startup P50", "ms", TELEMETRY_SOURCE.EXTENSION, "avg", {
    description: "Median cold start duration, from raw startup samples.",
  }),
  def("mobile.startup.p95", "Cold startup P95", "ms", TELEMETRY_SOURCE.EXTENSION, "avg", {
    description: "95th percentile cold start duration.",
  }),
  def("mobile.sync_success", "Mobile sync success rate", "%", TELEMETRY_SOURCE.DERIVED, "avg", {
    description: "Successful device synchronization attempts divided by all attempts.",
  }),

  // --- Devices and licensing -------------------------------------------------
  def("device.reporting", "Devices reporting", "devices", TELEMETRY_SOURCE.DERIVED, "avg", {
    description: "Devices that sent telemetry within the reporting threshold. Never equated with registered or active devices.",
    filters: ["range", "clinic", "platform", "version"],
  }),
  def("license.validations", "License validations", "evaluations", TELEMETRY_SOURCE.SOURCE, "sum", {
    description: "Eligibility evaluations performed by the Windows synchronization service.",
  }),
  def("license.failures", "Licensing failures", "evaluations", TELEMETRY_SOURCE.DERIVED, "sum", {
    description: "Evaluations that returned an ineligible result, grouped by sanitized failure reason.",
  }),
];

const BY_KEY = Object.fromEntries(METRIC_DEFINITIONS.map((entry) => [entry.key, entry]));

export function metricDefinition(key) {
  return BY_KEY[key] ?? null;
}

export function metricsByAvailability(availability) {
  return METRIC_DEFINITIONS.filter((entry) => entry.availability === availability);
}

export const INSTRUMENTATION_REQUIREMENTS = METRIC_DEFINITIONS.filter((entry) => entry.instrumentation).map((entry) => ({
  key: entry.key,
  name: entry.name,
  unit: entry.unit,
  requirement: entry.instrumentation,
  intervalSeconds: entry.intervalSeconds,
}));