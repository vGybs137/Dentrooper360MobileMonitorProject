import test from "node:test";
import assert from "node:assert/strict";
import { SimulationEngine } from "../engine.js";
import { buildOverview } from "../view.js";
import { buildClinics } from "../views/clinics.js";
import { HEALTH } from "../contracts.js";

const NOW = 1_767_225_600_000;

function counts(engine, options = {}) {
  const snapshot = engine.getSnapshot();
  const overview = buildOverview(snapshot, { rangeKey: "24h", realNow: NOW, ...options });
  const clinics = buildClinics(snapshot, { realNow: NOW, ...options });
  const overviewHealthy = overview.kpis.find((kpi) => kpi.id === "clinics_healthy").value;
  const clinicsHealthy = clinics.kpis.find((kpi) => kpi.id === "healthy").value;
  return { snapshot, overview, clinics, overviewHealthy, clinicsHealthy };
}

function assertSameClinicHealth(overview, clinics) {
  assert.equal(overview.clinics.length, clinics.all.length);
  for (const clinic of clinics.all) {
    const match = overview.clinics.find((item) => item.id === clinic.id);
    assert.ok(match, `overview missing clinic ${clinic.id}`);
    assert.equal(match.health, clinic.health, `${clinic.id} health diverged`);
  }
}

test("overview and clinics healthy counts match during normal operation", () => {
  const engine = new SimulationEngine({ now: NOW });
  const { overview, clinics, overviewHealthy, clinicsHealthy } = counts(engine);
  assert.equal(overviewHealthy, clinicsHealthy);
  assertSameClinicHealth(overview, clinics);
  assert.ok(clinicsHealthy > 0);
});

test("overview and clinics healthy counts match during a service outage", () => {
  const engine = new SimulationEngine({ now: NOW });
  engine.triggerScenario("service_fleet_failure");
  const { overview, clinics, overviewHealthy, clinicsHealthy } = counts(engine);
  assert.equal(overviewHealthy, clinicsHealthy);
  assertSameClinicHealth(overview, clinics);
  assert.ok(clinics.all.some((clinic) => clinic.health !== HEALTH.HEALTHY));
});

test("overview and clinics healthy counts match when clinics are degraded", () => {
  const engine = new SimulationEngine({ now: NOW });
  engine.triggerScenario("sync_backlog");
  const { overview, clinics, overviewHealthy, clinicsHealthy } = counts(engine);
  assert.equal(overviewHealthy, clinicsHealthy);
  assertSameClinicHealth(overview, clinics);
  assert.ok(
    clinics.all.some((clinic) => clinic.health === HEALTH.DEGRADED || clinic.health === HEALTH.UNHEALTHY),
    "sync backlog should degrade or fail at least one clinic",
  );
});

test("overview and clinics treat stale telemetry as not healthy", () => {
  const engine = new SimulationEngine({ now: NOW });
  const options = { realNow: NOW + 60 * 60_000, staleAfterMs: 60_000 };
  const { overview, clinics, overviewHealthy, clinicsHealthy } = counts(engine, options);
  assert.equal(overview.telemetry.stale, true);
  assert.equal(clinics.telemetry.stale, true);
  assert.equal(overviewHealthy, 0);
  assert.equal(clinicsHealthy, 0);
  assertSameClinicHealth(overview, clinics);
  assert.ok(clinics.all.every((clinic) => clinic.health !== HEALTH.HEALTHY));
});

test("overview and clinics treat missing telemetry as not healthy", () => {
  const engine = new SimulationEngine({ now: NOW });
  engine.triggerScenario("stale_telemetry");
  const { overview, clinics, overviewHealthy, clinicsHealthy } = counts(engine);
  assert.equal(overviewHealthy, clinicsHealthy);
  assertSameClinicHealth(overview, clinics);
  assert.ok(clinics.all.every((clinic) => clinic.health !== HEALTH.HEALTHY));
});
