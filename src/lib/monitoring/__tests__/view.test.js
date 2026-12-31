import test from "node:test";
import assert from "node:assert/strict";
import { SimulationEngine } from "../engine.js";
import { buildOverview } from "../view.js";
import { createMockProvider } from "../provider.js";
import { HEALTH } from "../contracts.js";

const NOW = 1_767_225_600_000;
const engine = new SimulationEngine({ now: NOW });
const snapshot = engine.getSnapshot();

test("the overview exposes every KPI the dashboard needs", () => {
  const overview = buildOverview(snapshot, { rangeKey: "24h", realNow: NOW });
  const ids = overview.kpis.map((kpi) => kpi.id);
  for (const required of [
    "clinics_total",
    "clinics_healthy",
    "clinics_degraded",
    "devices",
    "sessions",
    "api_availability",
    "api_error_rate",
    "sync_success",
    "sync_pending",
    "incidents",
  ]) {
    assert.ok(ids.includes(required), `missing KPI ${required}`);
  }
});

test("the API error-rate KPI matches the request series", () => {
  const overview = buildOverview(snapshot, { rangeKey: "24h", realNow: NOW });
  const requests = overview.charts.apiRequests.reduce((sum, point) => sum + point.requests, 0);
  const errors = overview.charts.apiRequests.reduce((sum, point) => sum + point.errors, 0);
  const kpi = overview.kpis.find((item) => item.id === "api_error_rate");
  assert.ok(Math.abs(kpi.value - (errors / requests) * 100) < 0.01);
});

test("the clinic filter scopes the estate", () => {
  const estate = buildOverview(snapshot, { rangeKey: "24h", realNow: NOW });
  const scoped = buildOverview(snapshot, { rangeKey: "24h", customerId: "cust_northgate", realNow: NOW });
  assert.equal(scoped.clinics.length, 1);
  assert.equal(scoped.scope.customerName, "Northgate Dental Group");
  assert.ok(scoped.charts.apiRequests[0].requests < estate.charts.apiRequests[0].requests);
  assert.ok(scoped.activity.errors.every((event) => !event.customerId || event.customerId === "cust_northgate"));
});

test("time ranges change bucket resolution but stay bounded", () => {
  const oneHour = buildOverview(snapshot, { rangeKey: "1h", realNow: NOW });
  const thirtyDays = buildOverview(snapshot, { rangeKey: "30d", realNow: NOW });
  assert.equal(oneHour.range.bucketMinutes, 1);
  assert.equal(thirtyDays.range.bucketMinutes, 360);
  assert.ok(thirtyDays.charts.apiRequests.length <= 130);
  assert.ok(thirtyDays.charts.apiLatency.every((point) => point.p99 >= point.p95 && point.p95 >= point.p50));
});

test("stale telemetry is flagged and never healthy", () => {
  const overview = buildOverview(snapshot, { rangeKey: "24h", realNow: NOW + 30 * 60_000, staleAfterMs: 60_000 });
  assert.equal(overview.telemetry.stale, true);
  assert.notEqual(overview.health.overall, HEALTH.HEALTHY);
});

test("the mock provider satisfies the provider contract", async () => {
  const provider = createMockProvider({ now: NOW });
  assert.equal(provider.kind, "mock");
  assert.equal(typeof provider.subscribe, "function");
  const overview = await provider.getOverview({ rangeKey: "6h", customerId: null, staleAfterMs: 120_000 });
  assert.equal(overview.range.key, "6h");
  assert.ok(overview.kpis.length >= 10);
  assert.ok(Array.isArray(overview.activity.liveEvents));
});