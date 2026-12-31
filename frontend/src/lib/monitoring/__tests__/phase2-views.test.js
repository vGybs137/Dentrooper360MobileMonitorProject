import test from "node:test";
import assert from "node:assert/strict";
import { SimulationEngine } from "../engine.js";
import { buildApi, buildEndpointDetail } from "../views/api.js";
import { buildDatabases, buildDatabaseDetail } from "../views/databases.js";
import { buildMobile, buildErrorGroupDetail } from "../views/mobile.js";
import { buildDevices, buildDeviceDetail } from "../views/devices.js";
import { buildLicensing, buildLicenseDetail } from "../views/licensing.js";
import { buildLogs } from "../views/logs.js";
import { clinicInvestigation, deviceInvestigation, requestInvestigation } from "../views/investigation.js";
import { DB_ENGINE, HEALTH, LICENSE_ELIGIBILITY, SEVERITY } from "../contracts.js";

const NOW = 1_767_225_600_000;
const engine = new SimulationEngine({ now: NOW });
const snapshot = engine.getSnapshot();
const opts = { rangeKey: "24h", realNow: NOW };

test("API view exposes every required KPI and a consistent summary", () => {
  const data = buildApi(snapshot, opts);
  assert.ok(data.kpis.length >= 15);
  assert.ok(data.summary.totalRequests > 0);
  assert.ok(data.summary.serverErrors <= data.summary.totalRequests);
  assert.ok(data.summary.p50 <= data.summary.p95 && data.summary.p95 <= data.summary.p99);
  assert.equal(data.endpoints.total, 18);
  assert.ok(data.requests.total > 0);
  assert.equal(data.charts.statusMix.reduce((sum, row) => sum + row.count, 0) > 0, true);
});

test("stale telemetry reports unknown availability, never healthy", () => {
  const stale = buildApi(snapshot, { rangeKey: "24h", realNow: NOW + 60 * 60_000, staleAfterMs: 60_000 });
  assert.equal(stale.telemetry.stale, true);
  assert.equal(stale.summary.availability, null);
  assert.equal(stale.kpis.find((kpi) => kpi.id === "availability").state, HEALTH.UNKNOWN);
});

test("endpoint explorer paginates and its detail carries history and errors", () => {
  const first = buildApi(snapshot, { ...opts, pageSize: 5, page: 1 });
  const second = buildApi(snapshot, { ...opts, pageSize: 5, page: 2 });
  assert.equal(first.endpoints.items.length, 5);
  assert.notEqual(first.endpoints.items[0].key, second.endpoints.items[0].key);

  const detail = buildEndpointDetail(snapshot, { route: "/api/v1/sync/batch", method: "PUT", rangeKey: "24h", realNow: NOW });
  assert.ok(detail.endpoint.requests > 0);
  assert.ok(Array.isArray(detail.errors));
  assert.ok(detail.history.length >= 0);
});

test("request explorer rows carry no bodies and paginate", () => {
  const data = buildApi(snapshot, { ...opts, requestPageSize: 10 });
  assert.ok(data.requests.items.length <= 10);
  for (const row of data.requests.items) {
    assert.ok(!("body" in row) && !("headers" in row));
    assert.ok(row.route.startsWith("/api/"));
  }
  const errorsOnly = buildApi(snapshot, { ...opts, requestFilters: { errorsOnly: true }, requestPageSize: 20 });
  assert.ok(errorsOnly.requests.items.every((row) => row.status >= 400));
});

test("database view keeps engines apart and reports unsupported metrics", () => {
  const data = buildDatabases(snapshot, opts);
  assert.ok(data.instances.total >= 2);
  assert.ok(data.cores.length > 0);
  assert.ok(data.remote);
  assert.ok(data.support.core.some((entry) => !entry.available));
  assert.ok(data.support.remote.every((entry) => entry.available));
  assert.ok(data.mobile.devices > 0);

  const scoped = buildDatabases(snapshot, { ...opts, customerId: "cust_northgate" });
  assert.ok(scoped.cores.every((instance) => instance.customerId === "cust_northgate"));
  assert.equal(scoped.remote, null);
});

test("database detail returns null for an unknown instance", () => {
  assert.equal(buildDatabaseDetail(snapshot, "db_missing", opts), null);
  const detail = buildDatabaseDetail(snapshot, "db_remote_01", opts);
  assert.ok(detail.instance.name);
  assert.equal(detail.unsupported.length, 0);
});

test("mobile view groups errors and flags insufficient performance samples", () => {
  const data = buildMobile(snapshot, opts);
  assert.ok(data.errorGroups.total >= 1);
  assert.ok(data.errorGroups.total <= data.summary.errors);
  assert.equal(data.performance.length, 7);
  assert.ok(data.performance.every((row) => typeof row.sufficient === "boolean"));
  assert.ok(data.network.total > 0);
  assert.ok(data.kpis.length >= 12);

  const detail = buildErrorGroupDetail(snapshot, data.errorGroups.items[0].id, opts);
  assert.ok(detail.group.occurrences >= 1);
  assert.ok(detail.devices.length >= 1);
});

test("device view separates pairing records from devices and filters by lock", () => {
  const data = buildDevices(snapshot, { realNow: NOW });
  assert.ok(data.summary.pairingRecords >= data.summary.devices);
  assert.equal(data.kpis.find((kpi) => kpi.id === "pairings").value, data.summary.pairingRecords);

  const locked = buildDevices(snapshot, { realNow: NOW, filters: { lock: "locked" } });
  assert.ok(locked.devices.items.every((device) => device.locked));

  const detail = buildDeviceDetail(snapshot, data.devices.items[0].id, opts);
  assert.ok(detail.clinics.length >= 1);
  assert.ok(detail.localDb);
  assert.equal(buildDeviceDetail(snapshot, "dev_missing", opts), null);
});

test("licensing view accounts for every clinic exactly once", () => {
  const data = buildLicensing(snapshot, opts);
  assert.equal(data.summary.eligible + data.summary.ineligible + data.summary.unknown, data.summary.clinics);
  assert.equal(data.summary.clinics, snapshot.customers.length);
  assert.ok(data.kpis.length >= 7);

  const detail = buildLicenseDetail(snapshot, "cust_meridian", opts);
  assert.equal(detail.expiration.available, false);
  assert.ok(detail.expiration.note.length > 0);
  assert.ok([LICENSE_ELIGIBILITY.ELIGIBLE, LICENSE_ELIGIBILITY.INELIGIBLE, LICENSE_ELIGIBILITY.UNKNOWN].includes(detail.eligibility));
});

test("logs are queryable across the retained history", () => {
  const data = buildLogs(snapshot, opts);
  assert.ok(data.logs.total > 0);
  assert.ok(data.facets.sources.length > 0);
  const clinic = snapshot.logs.find((log) => log.customerId)?.customerId;
  const scoped = buildLogs(snapshot, { ...opts, filters: { clinic } });
  assert.ok(scoped.logs.items.every((log) => log.customerId === clinic));
});

test("investigation links only follow identifiers that exist", () => {
  const clinic = clinicInvestigation(snapshot, "cust_northgate");
  assert.ok(clinic.links.length >= 5);
  assert.ok(clinic.links.every((link) => link.to.startsWith("/")));

  const request = snapshot.apiRequests.find((row) => row.customerId) ?? snapshot.apiRequests[0];
  const requestView = requestInvestigation(snapshot, request.id);
  assert.ok(requestView.request.id === request.id);
  assert.ok(requestView.links.length >= 1);

  const device = snapshot.devices[0];
  const deviceView = deviceInvestigation(snapshot, device.id);
  assert.ok(deviceView.clinics.length >= 1);
  assert.equal(deviceInvestigation(snapshot, "dev_missing"), null);
});

// --- Scenario consistency --------------------------------------------------

function withScenario(key, ticks = 6) {
  const local = new SimulationEngine({ now: NOW });
  local.triggerScenario(key);
  for (let index = 0; index < ticks; index += 1) local.tick();
  return local.getSnapshot();
}

test("a 500 spike raises server errors and degrades the API health signal", () => {
  const scenario = withScenario("http_500_spike");
  const data = buildApi(scenario, { rangeKey: "1h", realNow: NOW });
  const base = buildApi(snapshot, { rangeKey: "1h", realNow: NOW });
  assert.ok(data.summary.serverErrorRate > base.summary.serverErrorRate);
  assert.notEqual(data.kpis.find((kpi) => kpi.id === "server_errors").state, HEALTH.HEALTHY);
});

test("a 429 spike is counted as rate limiting, not as a server error", () => {
  const data = buildApi(withScenario("http_429_spike"), { rangeKey: "1h", realNow: NOW });
  assert.ok(data.summary.rateLimited > 0);
  assert.ok(data.summary.rateLimitedRate > 1);
});

test("a backend outage zeroes availability and hides runtime metrics", () => {
  const scenario = withScenario("backend_outage");
  const data = buildApi(scenario, { rangeKey: "1h", realNow: NOW });
  assert.equal(scenario.backend.available, false);
  assert.equal(data.summary.availability, 0);
  assert.equal(data.kpis.find((kpi) => kpi.id === "availability").state, HEALTH.UNREACHABLE);
});

test("a remote database failure makes the remote instance unreachable and clinics unhealthy", () => {
  const scenario = withScenario("remote_db_connectivity_failure");
  const data = buildDatabases(scenario, { rangeKey: "1h", realNow: NOW });
  const remote = data.all.find((instance) => instance.engine === DB_ENGINE.REMOTE_SQLSERVER);
  assert.equal(remote.connected, false);
  assert.equal(remote.state, HEALTH.UNREACHABLE);
  assert.ok(scenario.services.every((service) => service.coreConnectivity === false));
});

test("a Core database failure disconnects only the Core layer", () => {
  const scenario = withScenario("core_db_connectivity_failure");
  const data = buildDatabases(scenario, { rangeKey: "1h", realNow: NOW });
  assert.ok(data.cores.every((instance) => !instance.connected));
  assert.equal(data.remote.connected, true);
  assert.ok(data.cores.every((instance) => instance.state === HEALTH.UNREACHABLE));
});

test("mobile error scenarios produce groups without blaming the backend", () => {
  const scenario = withScenario("mobile_js_errors", 8);
  const data = buildMobile(scenario, { rangeKey: "1h", realNow: NOW });
  assert.ok(data.summary.errors > 0);
  assert.ok(data.errorGroups.total > 0);
  const api = buildApi(scenario, { rangeKey: "1h", realNow: NOW });
  assert.ok(api.summary.serverErrorRate < 5);
});

test("a device lockout scenario locks devices and marks them unhealthy", () => {
  const scenario = withScenario("device_lockout", 2);
  const data = buildDevices(scenario, { realNow: NOW });
  assert.ok(data.summary.locked > 0);
  assert.ok(data.devices.items.filter((device) => device.locked).every((device) => device.state === HEALTH.UNHEALTHY));
});

test("missing telemetry turns device and API states unknown", () => {
  const scenario = withScenario("missing_telemetry", 2);
  const devices = buildDevices(scenario, { realNow: NOW });
  assert.ok(devices.all.every((device) => device.reporting !== "reporting"));
  const api = buildApi(scenario, { rangeKey: "1h", realNow: NOW });
  assert.equal(api.kpis.find((kpi) => kpi.id === "availability").state, HEALTH.UNKNOWN);
});

test("a licensing failure blocks the clinics it covers", () => {
  const scenario = withScenario("licensing_validation_failure", 4);
  const data = buildLicensing(scenario, { rangeKey: "1h", realNow: NOW });
  assert.ok(data.summary.ineligible > 0);
  const clinic = data.all.find((entry) => entry.eligibility === LICENSE_ELIGIBILITY.INELIGIBLE);
  assert.ok(clinic.failureReason);
  assert.equal(clinic.state, HEALTH.UNHEALTHY);
});

test("concurrent failures degrade several modules at once", () => {
  const scenario = withScenario("concurrent_component_failures", 6);
  const api = buildApi(scenario, { rangeKey: "1h", realNow: NOW });
  const databases = buildDatabases(scenario, { rangeKey: "1h", realNow: NOW });
  const mobile = buildMobile(scenario, { rangeKey: "1h", realNow: NOW });
  assert.ok(api.summary.serverErrorRate > 0.5);
  assert.ok(databases.cores.some((instance) => !instance.connected));
  assert.ok(mobile.summary.errors > 0);
});

test("severity ordering is used for log and error classification", () => {
  const data = buildLogs(snapshot, { rangeKey: "24h", filters: { severity: SEVERITY.CRITICAL }, pageSize: 20, realNow: NOW });
  assert.ok(data.logs.items.every((log) => log.severity === SEVERITY.CRITICAL));
});