import test from "node:test";
import assert from "node:assert/strict";
import { HEALTH, COMPONENT } from "../contracts.js";
import { applyStaleness, computeHealth, higherIsBetter, isStale, lowerIsBetter, worstState } from "../health.js";

const NOW = 1_767_225_600_000;

test("thresholds classify each direction correctly", () => {
  assert.equal(lowerIsBetter(0.5, { healthy: 1, degraded: 4 }), HEALTH.HEALTHY);
  assert.equal(lowerIsBetter(2, { healthy: 1, degraded: 4 }), HEALTH.DEGRADED);
  assert.equal(lowerIsBetter(9, { healthy: 1, degraded: 4 }), HEALTH.UNHEALTHY);
  assert.equal(higherIsBetter(99.9, { healthy: 99.5, degraded: 97 }), HEALTH.HEALTHY);
  assert.equal(higherIsBetter(98, { healthy: 99.5, degraded: 97 }), HEALTH.DEGRADED);
  assert.equal(higherIsBetter(80, { healthy: 99.5, degraded: 97 }), HEALTH.UNHEALTHY);
});

test("stale telemetry is never reported as healthy", () => {
  assert.equal(applyStaleness(HEALTH.HEALTHY, true), HEALTH.UNKNOWN);
  assert.equal(applyStaleness(HEALTH.DEGRADED, true), HEALTH.DEGRADED);
  assert.equal(applyStaleness(HEALTH.HEALTHY, false), HEALTH.HEALTHY);
});

test("staleness uses an explicit threshold", () => {
  assert.equal(isStale(NOW - 30_000, NOW, 60_000), false);
  assert.equal(isStale(NOW - 90_000, NOW, 60_000), true);
  assert.equal(isStale(null, NOW, 60_000), true);
});

test("roll-up selects the worst state", () => {
  assert.equal(worstState([HEALTH.HEALTHY, HEALTH.DEGRADED]), HEALTH.DEGRADED);
  assert.equal(worstState([HEALTH.UNHEALTHY, HEALTH.UNREACHABLE]), HEALTH.UNREACHABLE);
  assert.equal(worstState([]), HEALTH.UNKNOWN);
});

test("missing telemetry degrades every component away from healthy", () => {
  const health = computeHealth({ now: NOW, lastTelemetryAt: null, staleNow: NOW });
  assert.notEqual(health.overall, HEALTH.HEALTHY);
  for (const component of health.components) {
    assert.notEqual(component.state, HEALTH.HEALTHY);
    assert.equal(component.stale, true);
  }
});

test("a database outage makes the remote database unreachable", () => {
  const health = computeHealth({ now: NOW, scenarioKey: "database_unreachable" });
  const database = health.components.find((component) => component.component === COMPONENT.REMOTE_DATABASE);
  assert.equal(database.state, HEALTH.UNREACHABLE);
  assert.equal(health.overall, HEALTH.UNREACHABLE);
});

test("an empty service fleet is unknown, not healthy", () => {
  const health = computeHealth({ now: NOW, services: [] });
  const fleet = health.components.find((component) => component.component === COMPONENT.WINDOWS_SERVICE);
  assert.equal(fleet.state, HEALTH.UNKNOWN);
});