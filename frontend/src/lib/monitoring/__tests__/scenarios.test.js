import test from "node:test";
import assert from "node:assert/strict";
import { SimulationEngine } from "../engine.js";
import { buildOverview } from "../view.js";
import { buildServices } from "../views/services.js";
import { buildClinics } from "../views/clinics.js";
import { buildSync } from "../views/sync.js";
import { buildOutbox } from "../views/outbox.js";
import { buildAuthSecurity } from "../views/auth.js";
import { COMPONENT, HEALTH, LICENSE_STATUS, SCENARIOS, SEVERITY, SYNC_STATUS } from "../contracts.js";

const NOW = 1_767_225_600_000;

function withScenario(key, ticks = 0) {
  const engine = new SimulationEngine({ now: NOW });
  engine.triggerScenario(key);
  for (let index = 0; index < ticks; index += 1) engine.tick();
  return engine.getSnapshot();
}

test("every declared scenario is handled by the engine", () => {
  assert.ok(SCENARIOS.length >= 15);
  for (const scenario of SCENARIOS) {
    const engine = new SimulationEngine({ now: NOW });
    engine.triggerScenario(scenario.key);
    const state = engine.getSnapshot();
    assert.equal(state.scenarioKey, scenario.key === "normal" ? null : scenario.key);
  }
});

test("a backend API outage degrades the API component and marks connectivity down", () => {
  const snapshot = withScenario("api_outage");
  const overview = buildOverview(snapshot, { rangeKey: "1h", realNow: NOW });
  const api = overview.health.components.find((component) => component.component === COMPONENT.BACKEND_API);
  assert.notEqual(api.state, HEALTH.HEALTHY);
  assert.ok(snapshot.services.every((service) => service.apiConnectivity === false));
});

test("a Core database disconnection makes the database unreachable and clinics unhealthy", () => {
  const snapshot = withScenario("database_unreachable");
  const overview = buildOverview(snapshot, { rangeKey: "1h", realNow: NOW });
  const database = overview.health.components.find((component) => component.component === COMPONENT.REMOTE_DATABASE);
  assert.equal(database.state, HEALTH.UNREACHABLE);
  assert.ok(snapshot.services.every((service) => service.coreConnectivity === false));
  const clinics = buildClinics(snapshot, { realNow: NOW });
  assert.ok(clinics.all.every((clinic) => clinic.health !== HEALTH.HEALTHY));
});

test("a service outage reaches the clinics those services manage", () => {
  const snapshot = withScenario("service_fleet_failure");
  const services = buildServices(snapshot, { realNow: NOW });
  assert.ok(services.all.some((service) => service.state === HEALTH.UNREACHABLE));
  const clinics = buildClinics(snapshot, { realNow: NOW });
  const affected = clinics.all.filter((clinic) => clinic.services.some((service) => service.state === HEALTH.UNREACHABLE));
  assert.ok(affected.length > 0);
  assert.ok(affected.every((clinic) => clinic.health !== HEALTH.HEALTHY));
});

test("a growing backlog increases pending records across modules", () => {
  const engine = new SimulationEngine({ now: NOW });
  const before = engine.getSnapshot();
  engine.triggerScenario("sync_backlog");
  for (let index = 0; index < 15; index += 1) engine.tick();
  const after = engine.getSnapshot();
  const pendingBefore = before.outbox.reduce((sum, entry) => sum + entry.pending, 0);
  const pendingAfter = after.outbox.reduce((sum, entry) => sum + entry.pending, 0);
  assert.ok(pendingAfter > pendingBefore);
  const outbox = buildOutbox(after, { rangeKey: "1h", realNow: NOW });
  assert.ok(outbox.summary.combined.pending > pendingBefore);
});

test("a stuck batch keeps a run in progress and flags the queue", () => {
  const snapshot = withScenario("stuck_batch");
  assert.ok(snapshot.syncExecutions.some((execution) => execution.stuck));
  const outbox = buildOutbox(snapshot, { rangeKey: "1h", realNow: NOW });
  assert.ok(outbox.summary.combined.stuckCount > 0);
  const sync = buildSync(snapshot, { rangeKey: "1h", realNow: NOW });
  assert.ok(sync.running.some((execution) => execution.stuck));
});

test("partial and repeated failures show up in the execution history", () => {
  const partial = withScenario("partial_sync_failure", 25);
  assert.ok(partial.syncExecutions.some((execution) => execution.status === SYNC_STATUS.PARTIAL));

  const repeated = withScenario("repeated_sync_failure", 25);
  const failures = repeated.syncExecutions.filter((execution) => execution.status === SYNC_STATUS.FAILED);
  assert.ok(failures.length > 0);
  const sync = buildSync(repeated, { rangeKey: "1h", realNow: NOW });
  assert.ok(sync.summary.failedTotal > 0);
});

test("elevated authentication failures raise the login failure rate", () => {
  const snapshot = withScenario("auth_attack", 30);
  const auth = buildAuthSecurity(snapshot, { rangeKey: "30d", realNow: NOW, pageSize: 10 });
  assert.ok(auth.summary.loginFailureRate > 10, `expected a high failure rate, got ${auth.summary.loginFailureRate}`);
  assert.ok(auth.kpis.find((kpi) => kpi.id === "elevated_clinics").value >= 0);
});

test("token reuse produces critical audit records and critical events", () => {
  const snapshot = withScenario("token_reuse", 60);
  const reuse = snapshot.authEvents.filter((record) => record.eventType === "RefreshReuseDetected");
  assert.ok(reuse.length > 0, "expected reuse detections");
  assert.ok(reuse.every((record) => record.derived.severity === SEVERITY.CRITICAL));
  assert.ok(snapshot.events.some((event) => event.severity === SEVERITY.CRITICAL));
  const auth = buildAuthSecurity(snapshot, { rangeKey: "30d", realNow: NOW, pageSize: 10 });
  assert.ok(auth.summary.tokenReuse > 0);
  assert.ok(auth.kpis.find((kpi) => kpi.id === "token_reuse").value > 0);
});

test("account lockout is reported as degraded, not critical", () => {
  const snapshot = withScenario("account_lockout", 60);
  const lockouts = snapshot.authEvents.filter((record) => record.eventType === "AccountLocked");
  assert.ok(lockouts.length > 0);
  assert.ok(lockouts.every((record) => record.derived.severity === SEVERITY.WARNING));
});

test("a license failure blocks the clinic it covers", () => {
  const snapshot = withScenario("license_failure");
  const service = snapshot.services.find((item) => item.customerId === "cust_meridian");
  assert.equal(service.licenseStatus, LICENSE_STATUS.INVALID);
  const clinics = buildClinics(snapshot, { realNow: NOW });
  const meridian = clinics.all.find((clinic) => clinic.id === "cust_meridian");
  assert.notEqual(meridian.health, HEALTH.HEALTHY);
  assert.equal(meridian.licenseStatus, LICENSE_STATUS.INVALID);
});

test("delayed synchronization is visible without a failure", () => {
  const snapshot = withScenario("delayed_sync");
  const sync = buildSync(snapshot, { rangeKey: "1h", realNow: NOW });
  assert.ok(sync.delayedClinics.some((clinic) => clinic.id === "cust_riverbend"));
});

test("multiple clinic issues degrade several tenants at once", () => {
  const snapshot = withScenario("multi_clinic_issue");
  const clinics = buildClinics(snapshot, { realNow: NOW });
  const unhealthy = clinics.all.filter((clinic) => clinic.health !== HEALTH.HEALTHY);
  assert.ok(unhealthy.length >= 2, `expected at least two affected clinics, got ${unhealthy.length}`);
});

test("missing telemetry becomes unknown and is never healthy", () => {
  const snapshot = withScenario("stale_telemetry");
  const services = buildServices(snapshot, { realNow: NOW });
  assert.ok(services.all.every((service) => service.state !== HEALTH.HEALTHY));
  const overview = buildOverview(snapshot, { rangeKey: "1h", realNow: NOW });
  assert.notEqual(overview.health.overall, HEALTH.HEALTHY);
  const clinics = buildClinics(snapshot, { realNow: NOW });
  assert.ok(clinics.all.every((clinic) => clinic.health !== HEALTH.HEALTHY));
});

test("normal operation clears the active scenario and restores the fleet", () => {
  const engine = new SimulationEngine({ now: NOW });
  engine.triggerScenario("service_fleet_failure");
  engine.triggerScenario("normal");
  const snapshot = engine.getSnapshot();
  assert.equal(snapshot.scenarioKey, null);
  assert.ok(snapshot.services.every((service) => service.state === HEALTH.HEALTHY));
});