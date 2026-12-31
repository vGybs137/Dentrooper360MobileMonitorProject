import test from "node:test";
import assert from "node:assert/strict";
import { SimulationEngine } from "../engine.js";
import { buildClinics, buildClinicDetail } from "../views/clinics.js";
import { clinicHealth } from "../health.js";
import { HEALTH } from "../contracts.js";

const NOW = 1_767_225_600_000;
const engine = new SimulationEngine({ now: NOW });
const snapshot = engine.getSnapshot();

test("clinic health rolls up every module for one tenant", () => {
  const data = buildClinics(snapshot, { realNow: NOW });
  assert.equal(data.all.length, snapshot.customers.length);
  assert.ok(data.all.every((clinic) => Object.values(HEALTH).includes(clinic.health)));
  assert.equal(data.kpis.find((kpi) => kpi.id === "clinics").value, data.all.length);
});

test("a service outage degrades the clinics it serves", () => {
  const local = new SimulationEngine({ now: NOW });
  local.triggerScenario("service_fleet_failure");
  const data = buildClinics(local.getSnapshot(), { realNow: NOW });
  const meridian = data.all.find((clinic) => clinic.id === "cust_meridian");
  assert.notEqual(meridian.health, HEALTH.HEALTHY);
  assert.ok(meridian.lastSyncAgeMs > 30 * 60_000);
  assert.ok(meridian.reasons.length > 0);
});

test("missing telemetry is unknown, never healthy", () => {
  const stale = buildClinics(snapshot, { realNow: NOW + 60 * 60_000, staleAfterMs: 60_000 });
  assert.ok(stale.all.every((clinic) => clinic.health !== HEALTH.HEALTHY));
  assert.equal(stale.telemetry.stale, true);
});

test("clinic health without a service is unknown", () => {
  const health = clinicHealth({
    clinic: { id: "cust_ghost" },
    services: [],
    pendingRecords: 0,
    lastSyncAt: null,
    now: NOW,
    stale: false,
  });
  assert.equal(health.state, HEALTH.UNKNOWN);
  assert.ok(health.reasons.some((reason) => /No synchronization service/.test(reason)));
});

test("filters and search narrow the inventory", () => {
  const searched = buildClinics(snapshot, { realNow: NOW, filters: { search: "kaizen" } });
  assert.equal(searched.clinics.total, 1);
  assert.match(searched.clinics.items[0].name, /Kaizen/);

  const healthy = buildClinics(snapshot, { realNow: NOW, filters: { health: "healthy" } });
  assert.ok(healthy.clinics.items.every((clinic) => clinic.health === HEALTH.HEALTHY));

  const region = buildClinics(snapshot, { realNow: NOW, filters: { region: "Austin, US" } });
  assert.equal(region.clinics.total, 1);
});

test("sorting by pending backlog puts the busiest clinic first", () => {
  const data = buildClinics(snapshot, { realNow: NOW, sort: { key: "pending", dir: "desc" }, pageSize: 8 });
  const pendings = data.clinics.items.map((clinic) => clinic.pending);
  assert.deepEqual(pendings, [...pendings].sort((a, b) => b - a));
});

test("clinic detail aggregates sync, queues, security, devices, service and events", () => {
  const detail = buildClinicDetail(snapshot, "cust_northgate", { rangeKey: "24h", realNow: NOW });
  assert.equal(detail.clinic.id, "cust_northgate");
  assert.ok(detail.kpis.length >= 6);
  assert.ok(detail.services.length >= 1);
  assert.ok(detail.outbox.pending >= 0);
  assert.ok(detail.sync.successRate >= 0);
  assert.ok(detail.devices.total > 0);
  assert.ok(detail.security.records.every((record) => record.customerId === "cust_northgate"));
  assert.ok(Array.isArray(detail.events));
  assert.ok(detail.charts.syncTrend.length > 0);
});

test("an unknown clinic returns no detail", () => {
  assert.equal(buildClinicDetail(snapshot, "cust_missing", { rangeKey: "24h", realNow: NOW }), null);
});

test("clinic last mobile age is a duration derived from last seen, not a timestamp", () => {
  const data = buildClinics(snapshot, { realNow: NOW });
  assert.ok(data.all.length > 0);
  for (const clinic of data.all) {
    if (clinic.lastMobileSyncAt) {
      assert.equal(clinic.lastMobileSyncAgeMs, snapshot.clock - clinic.lastMobileSyncAt);
      assert.ok(clinic.lastMobileSyncAgeMs >= 0);
      assert.ok(clinic.lastMobileSyncAgeMs < clinic.lastMobileSyncAt, "age must not be the raw last-seen timestamp");
    } else {
      assert.equal(clinic.lastMobileSyncAgeMs, null);
    }
  }
});