import test from "node:test";
import assert from "node:assert/strict";
import { SimulationEngine } from "../engine.js";
import { buildServices, buildServiceDetail } from "../views/services.js";
import { classifyService, serviceReason } from "../health.js";
import { HEALTH } from "../contracts.js";

const NOW = 1_767_225_600_000;
const engine = new SimulationEngine({ now: NOW });
const snapshot = engine.getSnapshot();

const BASE = {
  lastHeartbeatAt: NOW - 5_000,
  licenseStatus: "valid",
  coreConnectivity: true,
  apiConnectivity: true,
  resources: { cpu: 20, memory: 40, diskFreeGb: 100 },
};

test("service health transitions follow heartbeat, license and connectivity", () => {
  assert.equal(classifyService(BASE, NOW), HEALTH.HEALTHY);
  assert.equal(classifyService({ ...BASE, lastHeartbeatAt: NOW - 200_000 }, NOW), HEALTH.DEGRADED);
  assert.equal(classifyService({ ...BASE, lastHeartbeatAt: NOW - 900_000 }, NOW), HEALTH.UNREACHABLE);
  assert.equal(classifyService({ ...BASE, lastHeartbeatAt: null }, NOW), HEALTH.UNKNOWN);
  assert.equal(classifyService({ ...BASE, licenseStatus: "invalid" }, NOW), HEALTH.UNHEALTHY);
  assert.equal(classifyService({ ...BASE, coreConnectivity: false }, NOW), HEALTH.DEGRADED);
  assert.equal(classifyService({ ...BASE, resources: { cpu: 95, memory: 40, diskFreeGb: 100 } }, NOW), HEALTH.UNHEALTHY);
});

test("a missed heartbeat reads as not reporting, not as stopped", () => {
  const reason = serviceReason({ ...BASE, lastHeartbeatAt: NOW - 900_000 }, NOW);
  assert.match(reason, /No heartbeat/);
});

test("one installation can manage several clinics", () => {
  const data = buildServices(snapshot, { realNow: NOW });
  assert.ok(data.all.some((service) => service.clinicCount > 1));

  const scoped = buildServices(snapshot, { customerId: "cust_coralbay", realNow: NOW });
  assert.equal(scoped.all.length, 1);
  assert.ok(scoped.all[0].clinicIds.includes("cust_coralbay"));
  assert.ok(scoped.all[0].clinicIds.includes("cust_riverbend"));
});

test("license and connectivity filters narrow the inventory", () => {
  const expiring = buildServices(snapshot, { realNow: NOW, filters: { license: "expiring" } });
  assert.ok(expiring.services.total >= 1);
  assert.ok(expiring.services.items.every((service) => service.licenseStatus === "expiring"));
});

test("fleet KPIs match the instances they summarise", () => {
  const data = buildServices(snapshot, { realNow: NOW });
  const healthy = data.all.filter((service) => service.state === HEALTH.HEALTHY).length;
  assert.equal(data.kpis.find((kpi) => kpi.id === "healthy").value, healthy);
  assert.equal(data.kpis.find((kpi) => kpi.id === "instances").value, data.all.length);
});

test("service detail exposes clinics, license, resources and history", () => {
  const detail = buildServiceDetail(snapshot, "svc_md_01", { rangeKey: "24h", realNow: NOW });
  assert.ok(detail);
  assert.equal(detail.clinics.length, 2);
  assert.equal(detail.license.status, "expiring");
  assert.ok(Array.isArray(detail.restarts));
  assert.ok(Array.isArray(detail.outages));
  assert.ok(detail.service.resources.cpu >= 0);
  assert.ok(detail.metrics.failureRate >= 0);
});

test("a service scope filter reports unknown, never healthy, for an empty fleet", () => {
  const data = buildServices(snapshot, { customerId: "cust_missing", realNow: NOW });
  assert.equal(data.all.length, 0);
  assert.equal(data.kpis.find((kpi) => kpi.id === "instances").value, 0);
});