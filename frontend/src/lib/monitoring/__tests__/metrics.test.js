import test from "node:test";
import assert from "node:assert/strict";
import { metricValue, seriesFor, sumSeries } from "../metrics.js";

const WINDOW = { from: 1_767_225_600_000, to: 1_767_225_600_000 + 3_600_000, bucketMinutes: 5 };

test("a series is deterministic for identical inputs", () => {
  const first = seriesFor("api.requests", { ...WINDOW, seed: 7 });
  const second = seriesFor("api.requests", { ...WINDOW, seed: 7 });
  assert.deepEqual(first, second);
});

test("bucket count follows the requested window", () => {
  const points = seriesFor("api.requests", WINDOW);
  assert.equal(points.length, 13);
  assert.equal(points[1].t - points[0].t, 5 * 60_000);
});

test("scenario multipliers raise error metrics", () => {
  const normal = sumSeries(seriesFor("api.errors", WINDOW));
  const outage = sumSeries(seriesFor("api.errors", { ...WINDOW, scenarioKey: "api_outage" }));
  assert.ok(outage > normal * 5, `expected outage errors (${outage}) to exceed 5x baseline (${normal})`);
});

test("a clinic scope is a fraction of the whole estate", () => {
  const estate = metricValue("api.requests", WINDOW.from);
  const scoped = metricValue("api.requests", WINDOW.from, { customerId: "cust_northgate" });
  assert.ok(scoped > 0);
  assert.ok(scoped < estate);
});

test("sum aggregation scales with bucket width", () => {
  const oneMinute = sumSeries(seriesFor("api.requests", { ...WINDOW, bucketMinutes: 1 }));
  const fifteenMinutes = sumSeries(seriesFor("api.requests", { ...WINDOW, bucketMinutes: 15 }));
  assert.ok(Math.abs(oneMinute - fifteenMinutes) / oneMinute < 0.25);
});