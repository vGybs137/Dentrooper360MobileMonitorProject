import test from "node:test";
import assert from "node:assert/strict";
import { SimulationEngine } from "../engine.js";
import { ADVANCED_SCENARIOS, CAUSALITY, REGRESSION_STATE, SCENARIOS, USAGE_MODULE, getScenario } from "../contracts.js";
import { buildDependencies, buildTraceDetail, buildTraces } from "../views/traces.js";
import { buildCrashDetail, buildCrashes } from "../views/crashes.js";
import { buildRegressions, buildReleaseComparison, buildReleaseDetail, buildReleases } from "../views/releases.js";
import { buildUsage } from "../views/usage.js";
import { buildTelemetryHealth } from "../views/telemetry.js";
import { buildQueryPerformance } from "../views/queries.js";
import { buildMobilePerformance } from "../views/performance.js";

const NOW = 1_767_225_600_000;

function engineWith(scenarioKey, ticks = 4) {
  const engine = new SimulationEngine({ now: NOW, seed: 19 });
  if (scenarioKey) engine.triggerScenario(scenarioKey);
  for (let index = 0; index < ticks; index += 1) engine.tick();
  return engine;
}

test("every Phase 3 scenario is registered once and triggerable", () => {
  const keys = ADVANCED_SCENARIOS.map((scenario) => scenario.key);
  assert.equal(new Set(keys).size, keys.length);
  for (const key of keys) assert.ok(getScenario(key), `${key} is in the shared registry`);
  assert.ok(SCENARIOS.length >= 38 + ADVANCED_SCENARIOS.length);
});

test("trace explorer view model exposes filters, charts and a paged list", () => {
  const engine = engineWith();
  const data = buildTraces(engine.getSnapshot(), { rangeKey: "24h", pageSize: 10 });
  assert.ok(data.kpis.length >= 5);
  assert.ok(data.facets.operations.length > 0);
  assert.ok(data.charts.statusMix.length > 0);
  assert.ok(data.charts.trend.length > 0);
  assert.equal(data.traces.pageSize, 10);
  assert.ok(data.traces.total >= data.traces.items.length);

  const byOperation = buildTraces(engine.getSnapshot(), { rangeKey: "24h", filters: { operation: "mobile_sync_push" }, pageSize: 50 });
  assert.ok(byOperation.traces.items.every((trace) => trace.operationKey === "mobile_sync_push"));
});

test("trace detail resolves geometry and only real related records", () => {
  const engine = engineWith("slow_distributed_request");
  const snapshot = engine.getSnapshot();
  const trace = snapshot.traces[0];
  const detail = buildTraceDetail(snapshot, trace.traceId);
  assert.ok(detail);
  assert.equal(detail.trace.traceId, trace.traceId);
  assert.equal(detail.rows.length, trace.spans.length);
  assert.ok(detail.geometry.durationMs >= 0);
  assert.equal(buildTraceDetail(snapshot, "trc_missing"), null);

  if (detail.related.customer) assert.ok(snapshot.customers.some((customer) => customer.id === detail.related.customer.id));
  if (detail.related.release) assert.equal(detail.related.release.version, trace.appVersion);
  if (detail.related.device) assert.ok(snapshot.devices.some((device) => device.id === detail.related.device.id));
});

test("dependency view classifies evidence without claiming causation", () => {
  const engine = engineWith("failed_database_span", 6);
  const data = buildDependencies(engine.getSnapshot(), { rangeKey: "24h" });
  assert.ok(data.edges.length > 0);
  assert.ok(data.nodes.length > 0);
  assert.ok(data.evidence.length > 0);
  for (const item of data.evidence) {
    assert.ok(Object.values(CAUSALITY).includes(item.classification));
    if (item.classification === CAUSALITY.CORRELATED_EVENT) {
      assert.ok(!/caused by|caused the|root cause is/i.test(item.summary), "correlation is never phrased as causation");
    }
  }
});

test("crash views expose groups, detail and sanitized diagnostics", () => {
  const engine = engineWith("native_ios_crash", 6);
  const snapshot = engine.getSnapshot();
  const data = buildCrashes(snapshot, { rangeKey: "24h" });
  assert.ok(data.groups.items.length > 0);
  assert.ok(data.charts.byCategory.length > 0);
  assert.ok(snapshot.crashReports.some((report) => report.platform === "ios"), "the iOS scenario produces iOS crashes");

  const group = data.groups.items[0];
  const detail = buildCrashDetail(snapshot, group.id);
  assert.ok(detail);
  assert.ok(detail.stack.length > 0);
  assert.ok(detail.breadcrumbs.length > 0);
  assert.equal(detail.environment.platform, detail.latest.platform);
  assert.equal(buildCrashDetail(snapshot, "crash_missing"), null);
});

test("release views expose adoption, comparison and regression records", () => {
  const engine = engineWith();
  const snapshot = engine.getSnapshot();
  const data = buildReleases(snapshot, { rangeKey: "24h" });
  assert.ok(data.releases.items.length > 0);
  assert.ok(data.releases.items.every((release) => typeof release.componentLabel === "string"));

  const release = data.releases.items[0];
  const detail = buildReleaseDetail(snapshot, release.id);
  assert.ok(detail);
  assert.equal(detail.release.id, release.id);
  assert.equal(buildReleaseDetail(snapshot, "rel_missing"), null);

  const comparison = buildReleaseComparison(snapshot, { component: "mobile_app" });
  assert.ok(comparison);
  assert.ok(comparison.rows.every((row) => typeof row.sampleSize === "number"));

  const regressions = buildRegressions(snapshot);
  assert.ok(regressions.rows.every((row) => [REGRESSION_STATE.DETECTED, REGRESSION_STATE.INSUFFICIENT, REGRESSION_STATE.WITHIN].includes(row.state)));
});

test("usage view exposes aggregates, breakdowns and definitions", () => {
  const engine = engineWith();
  const data = buildUsage(engine.getSnapshot(), { rangeKey: "7d" });
  assert.ok(data.kpis.length >= 6);
  assert.ok(data.charts.daily.length > 0);
  assert.equal(data.platforms.length, 2);
  assert.ok(data.screens.length > 0);
  assert.ok(data.clinics.length > 0);
  assert.ok(data.versions.length > 0);
  assert.ok(Object.keys(data.definitions).length >= 4);

  const filtered = buildUsage(engine.getSnapshot(), { rangeKey: "7d", filters: { module: USAGE_MODULE.CALENDAR } });
  assert.equal(filtered.modules.length, 1);
  assert.equal(filtered.modules[0].key, USAGE_MODULE.CALENDAR);
});

test("telemetry health view separates pipeline health from monitored components", () => {
  const engine = engineWith();
  const healthy = buildTelemetryHealth(engine.getSnapshot());
  assert.equal(healthy.available, true);
  assert.ok(healthy.kpis.length >= 10);
  assert.ok(healthy.sources.length > 0);
  assert.ok(healthy.series.length > 0);
  assert.ok(healthy.sources.every((source) => typeof source.coveragePct === "number"));
  assert.equal(healthy.componentsMarkedStopped, false);

  const outage = buildTelemetryHealth(engineWith("telemetry_outage").getSnapshot());
  assert.equal(outage.unavailable, true);
  assert.ok(outage.issues.some((issue) => issue.key === "ingestion_outage"));
});

test("query performance view reports engine capability, efficiency and contention", () => {
  const engine = engineWith("database_blocking", 5);
  const data = buildQueryPerformance(engine.getSnapshot(), { rangeKey: "24h" });
  assert.ok(data.queries.items.length > 0);
  assert.equal(data.engines.length, 3);
  assert.equal(data.capability.length, 3);
  assert.ok(data.efficiency.length > 0);
  assert.ok(data.efficiency.every((row) => ["source", "derived", "extension"].includes(row.indexUsageSource)));
  assert.ok(data.summary.contention > 0, "blocking produces contention events");
  assert.ok(data.charts.contentionMix.length > 0);
});

test("advanced mobile performance covers every module and the calendar instrumentation", () => {
  const engine = engineWith("calendar_scroll_regression", 6);
  const data = buildMobilePerformance(engine.getSnapshot(), { rangeKey: "24h" });
  assert.ok(data.rendering.kpis.length >= 5);
  assert.ok(data.resources.kpis.length >= 3);
  assert.ok(data.features.rows.length >= 7);
  assert.ok(data.features.rows.some((row) => row.module === USAGE_MODULE.CALENDAR));
  assert.ok(data.features.calendar.densityMax !== null);
  const calendar = data.features.rows.find((row) => row.module === USAGE_MODULE.CALENDAR);
  assert.ok(calendar.p95 > 0);
});

test("release-specific scenarios move the releases they belong to", () => {
  const snapshot = engineWith("release_crash_increase", 6).getSnapshot();
  const mobile = snapshot.releases.filter((release) => release.component === "mobile_app");
  assert.ok(snapshot.regressions.some((regression) => regression.metric === "native_crash_rate"));
  assert.ok(mobile[0].crashFreeSessions < mobile[1].crashFreeSessions);

  const adoption = engineWith("adoption_increase", 6).getSnapshot();
  const adoptionMobile = adoption.releases.filter((release) => release.component === "mobile_app");
  assert.ok(adoptionMobile[0].adoptionPct > adoptionMobile[1].adoptionPct);

  const syncRegression = engineWith("service_version_sync_failure", 6)
    .getSnapshot()
    .regressions.find((regression) => regression.metric === "sync_success_rate");
  assert.ok(syncRegression);
  assert.equal(syncRegression.state, REGRESSION_STATE.DETECTED);

  const insufficient = engineWith("insufficient_samples", 4).getSnapshot();
  assert.ok(insufficient.regressions.some((regression) => regression.state === REGRESSION_STATE.INSUFFICIENT));
});

test("every Phase 3 scenario runs without breaking the snapshot", () => {
  for (const scenario of ADVANCED_SCENARIOS) {
    const snapshot = engineWith(scenario.key, 2).getSnapshot();
    assert.ok(Array.isArray(snapshot.traces));
    assert.ok(Array.isArray(snapshot.crashReports));
    assert.ok(Array.isArray(snapshot.regressions));
    assert.ok(snapshot.telemetryHealth);
    assert.ok(snapshot.usage);
    assert.equal(snapshot.scenarioKey, scenario.key);
  }
});

test("clearing a scenario resets advanced flags and the pipeline state", () => {
  const engine = engineWith("telemetry_outage", 3);
  assert.equal(buildTelemetryHealth(engine.getSnapshot()).state, "unavailable");
  engine.clearScenario();
  engine.tick();
  assert.notEqual(buildTelemetryHealth(engine.getSnapshot()).state, "unavailable");
  assert.equal(engine.getSnapshot().advancedFlags.telemetryOutage, undefined);
});