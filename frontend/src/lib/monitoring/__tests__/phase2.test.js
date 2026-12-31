import test from "node:test";
import assert from "node:assert/strict";
import { SimulationEngine } from "../engine.js";
import { classifyHttpStatus, endpointRows, isBackendFailure, percentileFromSamples, ratePercent, summariseSamples } from "../api-metrics.js";
import { fingerprintFor, groupErrors, normalizeMessage } from "../error-groups.js";
import { DB_ENGINE, DB_METRIC, DB_METRIC_SUPPORT, DB_METRIC_UNAVAILABLE, LICENSE_ELIGIBILITY, TELEMETRY_SOURCE, dbMetricSupport } from "../contracts.js";
import { INSTRUMENTATION_REQUIREMENTS, METRIC_DEFINITIONS, metricDefinition } from "../metric-catalog.js";
import { deviceReporting, eligibilityFor, deviceState } from "../observability.js";
import { buildLogs } from "../views/logs.js";
import { HEALTH } from "../contracts.js";

const NOW = 1_767_225_600_000;
const engine = new SimulationEngine({ now: NOW });
const snapshot = engine.getSnapshot();

test("HTTP status classification separates client, auth, authorization, rate limiting and server errors", () => {
  assert.equal(classifyHttpStatus(200), "success");
  assert.equal(classifyHttpStatus(204), "success");
  assert.equal(classifyHttpStatus(302), "redirect");
  assert.equal(classifyHttpStatus(400), "client_error");
  assert.equal(classifyHttpStatus(401), "authentication");
  assert.equal(classifyHttpStatus(403), "authorization");
  assert.equal(classifyHttpStatus(404), "client_error");
  assert.equal(classifyHttpStatus(429), "rate_limited");
  assert.equal(classifyHttpStatus(500), "server_error");
  assert.equal(classifyHttpStatus(503), "server_error");

  assert.equal(isBackendFailure(400), false);
  assert.equal(isBackendFailure(401), false);
  assert.equal(isBackendFailure(429), false);
  assert.equal(isBackendFailure(500), true);
});

test("percentiles use nearest rank over raw samples", () => {
  const samples = Array.from({ length: 100 }, (_, index) => index + 1);
  assert.equal(percentileFromSamples(samples, 0.5), 50);
  assert.equal(percentileFromSamples(samples, 0.95), 95);
  assert.equal(percentileFromSamples(samples, 0.99), 99);
  assert.equal(percentileFromSamples([], 0.95), 0);
  assert.equal(summariseSamples([]).count, 0);
  assert.equal(summariseSamples(samples).avg, 50.5);
});

test("a rate with no denominator is unknown, never zero", () => {
  assert.equal(ratePercent(5, 0), null);
  assert.equal(ratePercent(0, 0), null);
  assert.equal(ratePercent(5, 10), 50);
});

test("global percentiles are not the average of endpoint percentiles", () => {
  const rows = endpointRows({ totalRequests: 100_000, windowMs: 24 * 3_600_000, seed: 1, now: NOW });
  const averageEndpointP95 = rows.reduce((sum, row) => sum + row.p95, 0) / rows.length;
  const volumeWeighted = rows.reduce((sum, row) => sum + row.p95 * row.requests, 0) / rows.reduce((sum, row) => sum + row.requests, 0);
  assert.notEqual(Math.round(averageEndpointP95), Math.round(volumeWeighted));
  for (const row of rows) assert.ok(row.p50 <= row.p95 && row.p95 <= row.p99);
});

test("endpoint rows distribute volume without losing it", () => {
  const rows = endpointRows({ totalRequests: 50_000, windowMs: 24 * 3_600_000, seed: 7, now: NOW });
  const sum = rows.reduce((total, row) => total + row.requests, 0);
  assert.ok(Math.abs(sum - 50_000) / 50_000 < 0.15);
  assert.equal(new Set(rows.map((row) => row.key)).size, rows.length);
});

test("error fingerprints are stable across identifiers and volatile text", () => {
  const first = fingerprintFor("js_runtime", "TypeError at device dev_9f2a after 12 retries");
  const second = fingerprintFor("js_runtime", "TypeError at device dev_1b7c after 4 retries");
  assert.equal(first, second);
  assert.notEqual(first, fingerprintFor("network", "TypeError at device dev_9f2a after 12 retries"));
  assert.match(normalizeMessage("Error 42 at 0x9f2a"), /<n>/);
});

test("error groups aggregate occurrences, devices and versions", () => {
  const groups = groupErrors(snapshot.mobileErrors);
  assert.ok(groups.length > 0);
  const total = groups.reduce((sum, group) => sum + group.occurrences, 0);
  assert.equal(total, snapshot.mobileErrors.length);
  assert.ok(groups.every((group) => group.occurrences >= 1 && group.deviceCount >= 1));
  assert.ok(groups.some((group) => group.occurrences > 1));
});

test("database capability is per engine, and unsupported is an explicit answer", () => {
  for (const metric of Object.values(DB_METRIC)) {
    assert.ok(DB_METRIC_SUPPORT[DB_ENGINE.REMOTE_SQLSERVER][metric], `remote missing ${metric}`);
  }
  assert.equal(dbMetricSupport(DB_ENGINE.CORE_SQLSERVER, DB_METRIC.DEADLOCKS), DB_METRIC_UNAVAILABLE);
  assert.equal(dbMetricSupport(DB_ENGINE.CORE_SQLSERVER, DB_METRIC.POOL_UTILISATION), DB_METRIC_UNAVAILABLE);
  assert.equal(dbMetricSupport(DB_ENGINE.CORE_SQLSERVER, DB_METRIC.CONNECTIVITY), TELEMETRY_SOURCE.SOURCE);
  assert.equal(dbMetricSupport(DB_ENGINE.MOBILE_SQLITE, DB_METRIC.POOL_UTILISATION), DB_METRIC_UNAVAILABLE);
  assert.equal(dbMetricSupport("unknown_engine", DB_METRIC.SIZE), DB_METRIC_UNAVAILABLE);
});

test("every shared metric definition is complete", () => {
  assert.ok(METRIC_DEFINITIONS.length > 20);
  for (const definition of METRIC_DEFINITIONS) {
    assert.ok(definition.key && definition.name && definition.unit, `incomplete ${definition.key}`);
    assert.ok(["available", "derived", "instrument"].includes(definition.availability));
    assert.ok(["sum", "avg"].includes(definition.aggregation));
    assert.ok(definition.ranges.length > 0);
    assert.ok(definition.filters.includes("range"));
    assert.ok(definition.privacy.length > 0);
  }
  assert.equal(metricDefinition("api.latency.p95").availability, "instrument");
  assert.ok(INSTRUMENTATION_REQUIREMENTS.some((entry) => entry.key === "backend.cpu"));
});

test("device reporting distinguishes reporting, delayed, silent and never", () => {
  assert.equal(deviceReporting({ lastTelemetryAt: NOW - 60_000 }, NOW), "reporting");
  assert.equal(deviceReporting({ lastTelemetryAt: NOW - 60 * 60_000 }, NOW), "delayed");
  assert.equal(deviceReporting({ lastTelemetryAt: NOW - 30 * 60 * 60_000 }, NOW), "silent");
  assert.equal(deviceReporting({ lastTelemetryAt: null }, NOW), "never");
  assert.equal(deviceState({ lastTelemetryAt: null, customerId: "c", locked: false }, NOW).state, HEALTH.UNKNOWN);
});

test("pairing records, devices and memberships are distinct", () => {
  const pairingRecords = snapshot.devices.reduce((sum, device) => sum + device.clinicIds.length, 0);
  assert.ok(pairingRecords > snapshot.devices.length);
  assert.ok(snapshot.devices.some((device) => device.clinicIds.length > 1));
  assert.ok(snapshot.devices.every((device) => device.clinicIds.includes(device.customerId)));
});

test("licensing eligibility transitions map every service state", () => {
  assert.equal(eligibilityFor({ licenseStatus: "valid" }), LICENSE_ELIGIBILITY.ELIGIBLE);
  assert.equal(eligibilityFor({ licenseStatus: "expiring" }), LICENSE_ELIGIBILITY.ELIGIBLE);
  assert.equal(eligibilityFor({ licenseStatus: "invalid" }), LICENSE_ELIGIBILITY.INELIGIBLE);
  assert.equal(eligibilityFor({ licenseStatus: "unverified" }), LICENSE_ELIGIBILITY.UNKNOWN);
  assert.equal(eligibilityFor(null), LICENSE_ELIGIBILITY.UNKNOWN);
});

test("log filtering, sorting and pagination work on the retained buffer", () => {
  const all = buildLogs(snapshot, { rangeKey: "24h", pageSize: 25, realNow: NOW });
  assert.ok(all.logs.total > 0);
  assert.equal(all.logs.items.length, Math.min(25, all.logs.total));

  const sorted = buildLogs(snapshot, { rangeKey: "24h", sort: { key: "timestamp", dir: "asc" }, pageSize: 10, realNow: NOW });
  const times = sorted.logs.items.map((log) => log.timestamp);
  assert.deepEqual(times, [...times].sort((a, b) => a - b));

  const pageTwo = buildLogs(snapshot, { rangeKey: "24h", page: 2, pageSize: 10, realNow: NOW });
  assert.notEqual(all.logs.items[0].id, pageTwo.logs.items[0].id);

  const errors = buildLogs(snapshot, { rangeKey: "24h", filters: { severity: "error" }, pageSize: 50, realNow: NOW });
  assert.ok(errors.logs.items.every((log) => log.severity === "error"));

  const source = snapshot.logs[0].source;
  const bySource = buildLogs(snapshot, { rangeKey: "24h", filters: { source }, pageSize: 50, realNow: NOW });
  assert.ok(bySource.logs.items.every((log) => log.source === source));
});

test("monitoring records never carry payloads, credentials or tokens", () => {
  const forbidden = ["password", "credential", "hash", "token", "secret", "body", "headers", "authorization", "connectionstring"];
  const scan = (value, path) => {
    if (value === null || value === undefined) return;
    if (typeof value === "object") {
      for (const [key, child] of Object.entries(value)) {
        assert.ok(!forbidden.some((word) => key.toLowerCase().includes(word)), `forbidden field ${path}.${key}`);
        scan(child, `${path}.${key}`);
      }
    }
  };
  scan(snapshot.apiRequests.slice(0, 40), "apiRequests");
  scan(snapshot.logs.slice(0, 60), "logs");
  scan(snapshot.devices.slice(0, 20), "devices");
  scan(snapshot.licenseValidations.slice(0, 20), "licenseValidations");

  for (const request of snapshot.apiRequests.slice(0, 60)) {
    assert.ok(!/\d{2,}/.test(request.route.replace("/api/v1", "")), `route not normalized: ${request.route}`);
  }
});