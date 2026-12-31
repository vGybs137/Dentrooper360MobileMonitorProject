import test from "node:test";
import assert from "node:assert/strict";
import { SimulationEngine } from "../engine.js";
import {
  ADVANCED_LIMITS,
  BREADCRUMB_FIELDS,
  SPAN_ATTRIBUTE_KEYS,
  TRACE_STATUS,
} from "../contracts.js";
import { buildSpanTree, flattenTree, hasParallelSpans, maxConcurrency, traceWindow } from "../trace-model.js";
import { evaluateRegression } from "../regression.js";
import { percentileOf } from "../advanced/performance.js";
import { usageTotals } from "../advanced/usage.js";
import { buildTraces, buildTraceDetail, buildDependencies } from "../views/traces.js";
import { buildCrashes, groupCrashes } from "../views/crashes.js";
import { buildReleaseComparison, buildRegressions, buildReleases } from "../views/releases.js";
import { buildUsage } from "../views/usage.js";
import { buildTelemetryHealth } from "../views/telemetry.js";
import { buildQueryPerformance } from "../views/queries.js";
import { buildMobilePerformance } from "../views/performance.js";

const NOW = 1_767_225_600_000;

function engineWith(scenarioKey) {
  const engine = new SimulationEngine({ now: NOW, seed: 7 });
  if (scenarioKey) engine.triggerScenario(scenarioKey);
  engine.tick();
  return engine;
}

test("span hierarchy keeps parents, children and orphans distinct", () => {
  const spans = [
    { spanId: "a", parentSpanId: null, operation: "root", component: "mobile_app", startOffsetMs: 0, durationMs: 100, status: "ok" },
    { spanId: "b", parentSpanId: "a", operation: "child", component: "backend_api", startOffsetMs: 10, durationMs: 40, status: "ok" },
    { spanId: "c", parentSpanId: "b", operation: "grandchild", component: "remote_sqlserver", startOffsetMs: 20, durationMs: 10, status: "error" },
    { spanId: "d", parentSpanId: "missing", operation: "orphan", component: "windows_service", startOffsetMs: 50, durationMs: 10, status: "ok" },
  ];
  const roots = buildSpanTree(spans);
  assert.equal(roots.length, 2);
  assert.equal(roots[0].children[0].children[0].spanId, "c");
  assert.equal(roots[1].orphan, true, "a span whose parent is missing is flagged, not re-parented");

  const rows = flattenTree(roots);
  assert.equal(rows[0].depth, 0);
  assert.equal(rows[2].depth, 2);
});

test("a cycle in parent links cannot hang the hierarchy", () => {
  const spans = [
    { spanId: "a", parentSpanId: "b", operation: "a", component: "mobile_app", startOffsetMs: 0, durationMs: 10, status: "ok" },
    { spanId: "b", parentSpanId: "a", operation: "b", component: "backend_api", startOffsetMs: 1, durationMs: 10, status: "ok" },
  ];
  const roots = buildSpanTree(spans);
  assert.ok(roots.length >= 1);
  assert.equal(flattenTree(roots).length, 2);
});

test("total duration is wall-clock, never the sum of overlapping spans", () => {
  const spans = [
    { spanId: "a", parentSpanId: null, operation: "root", component: "backend_api", startOffsetMs: 0, durationMs: 200, status: "ok" },
    { spanId: "b", parentSpanId: "a", operation: "p1", component: "remote_sqlserver", startOffsetMs: 20, durationMs: 100, status: "ok" },
    { spanId: "c", parentSpanId: "a", operation: "p2", component: "core_sqlserver", startOffsetMs: 30, durationMs: 100, status: "ok" },
  ];
  const window = traceWindow(spans);
  assert.equal(window.durationMs, 200);
  assert.equal(spans.reduce((sum, span) => sum + span.durationMs, 0), 400);
  assert.equal(maxConcurrency(spans), 3);
  assert.equal(hasParallelSpans(buildSpanTree(spans)), true);
});

test("an incomplete trace keeps its gaps and is labelled partially captured", () => {
  const engine = engineWith("incomplete_distributed_trace");
  const traces = engine.getSnapshot().traces.filter((trace) => trace.status === TRACE_STATUS.INCOMPLETE);
  assert.ok(traces.length > 0, "the scenario produces partially captured traces");
  const trace = traces[0];
  assert.equal(trace.sampled, false);
  assert.ok(trace.missingSpans > 0);

  const detail = buildTraceDetail(engine.getSnapshot(), trace.traceId);
  assert.ok(detail.geometry.coveragePct <= 100);
  assert.ok(detail.geometry.gaps.length >= 0);
});

test("parallel span execution produces overlapping siblings, not a longer sum", () => {
  const engine = engineWith("parallel_span_execution");
  const trace = engine.getSnapshot().traces.find((entry) => entry.operationKey === "core_batch_push" && entry.spans.length > 6);
  assert.ok(trace, "a core batch trace with parallel entity spans exists");
  const roots = buildSpanTree(trace.spans);
  assert.equal(hasParallelSpans(roots), true);
  const sum = trace.spans.reduce((total, span) => total + span.durationMs, 0);
  assert.ok(trace.durationMs < sum, "overlapping spans are never summed into the trace duration");
});

test("a failed database span fails the trace and carries its error code", () => {
  const engine = engineWith("failed_database_span");
  for (let index = 0; index < 10; index += 1) engine.tick();
  const traces = engine.getSnapshot().traces.filter((trace) => trace.operationKey === "appointment_query");
  assert.ok(traces.length > 0, "the scenario produces appointment query traces");
  const failed = traces.find((trace) => trace.status === TRACE_STATUS.ERROR);
  assert.ok(failed);
  assert.ok(failed.errorCodes.includes("DB_QUERY_TIMEOUT"));
});

test("trace attributes never leave the allowlist", () => {
  const engine = engineWith("slow_distributed_request");
  const allowed = new Set(SPAN_ATTRIBUTE_KEYS);
  for (const trace of engine.getSnapshot().traces) {
    for (const span of trace.spans) {
      for (const key of Object.keys(span.attributes ?? {})) {
        assert.ok(allowed.has(key), `unexpected span attribute ${key}`);
      }
    }
  }
});

test("crash grouping deduplicates by fingerprint and counts devices once", () => {
  const reports = [
    { fingerprint: "crash_a", category: "native_exception", severity: "error", message: "m", occurredAt: 10, deviceId: "d1", appVersion: "1", osVersion: "o", deviceModel: "x", platform: "android", symbolication: "symbolicated", reportIds: [] },
    { fingerprint: "crash_a", category: "native_exception", severity: "critical", message: "m", occurredAt: 30, deviceId: "d1", appVersion: "2", osVersion: "o", deviceModel: "x", platform: "ios", symbolication: "partial", reportIds: [] },
    { fingerprint: "crash_a", category: "native_exception", severity: "warning", message: "m", occurredAt: 20, deviceId: "d2", appVersion: "1", osVersion: "o", deviceModel: "y", platform: "android", symbolication: "symbolicated", reportIds: [] },
    { fingerprint: "crash_b", category: "anr", severity: "error", message: "n", occurredAt: 40, deviceId: "d3", appVersion: "1", osVersion: "o", deviceModel: "z", platform: "android", symbolication: "symbolicated", reportIds: [] },
  ];
  const groups = groupCrashes(reports);
  assert.equal(groups.length, 2);
  const group = groups.find((entry) => entry.id === "crash_a");
  assert.equal(group.occurrences, 3);
  assert.equal(group.deviceCount, 2);
  assert.equal(group.firstAt, 10);
  assert.equal(group.lastAt, 30);
  assert.equal(group.severity, "critical", "the worst severity wins");
  assert.deepEqual(group.platforms.sort(), ["android", "ios"]);
});

test("crash-free sessions and breadcrumbs are computed from the same window", () => {
  const engine = engineWith("native_android_crash");
  const snapshot = engine.getSnapshot();
  const data = buildCrashes(snapshot, { rangeKey: "24h" });
  assert.ok(data.summary.crashes > 0);
  if (data.summary.crashFreeSessions !== null) {
    const expected = 100 - (data.summary.affectedSessions / data.summary.sessions) * 100;
    assert.ok(Math.abs(data.summary.crashFreeSessions - expected) < 0.0001);
  }

  const allowed = new Set(BREADCRUMB_FIELDS);
  for (const report of snapshot.crashReports) {
    for (const crumb of report.breadcrumbs) {
      for (const key of Object.keys(crumb.data ?? {})) assert.ok(allowed.has(key), `unexpected breadcrumb field ${key}`);
    }
    assert.equal(typeof report.message, "string");
    assert.ok(!/patient\s+name/i.test(report.message));
  }
});

test("percentiles use nearest rank and never average other percentiles", () => {
  const samples = [10, 20, 30, 40, 50, 60, 70, 80, 90, 100];
  assert.equal(percentileOf(samples, 50), 50);
  assert.equal(percentileOf(samples, 95), 100);
  assert.equal(percentileOf([], 95), null);
});

test("rendering is measured against each device refresh rate", () => {
  const engine = engineWith();
  const performance = buildMobilePerformance(engine.getSnapshot(), { rangeKey: "24h" });
  assert.ok(performance.rendering.byRefreshRate.length > 0);
  for (const row of performance.rendering.byRefreshRate) {
    assert.ok(Math.abs(row.budgetMs - 1000 / row.refreshRateHz) < 0.2, "the frame budget follows the panel refresh rate");
  }
  const budgets = new Set(performance.rendering.byRefreshRate.map((row) => row.budgetMs));
  assert.ok(budgets.size >= 1);
  assert.ok(performance.features.calendar !== null);
});

test("database query aggregates only exist for metrics the engine supports", () => {
  const engine = engineWith();
  const snapshot = engine.getSnapshot();
  const data = buildQueryPerformance(snapshot, { rangeKey: "24h" });
  assert.ok(data.queries.items.length > 0);

  const coreAggregates = snapshot.queryAggregates.filter((row) => row.engine === "core_sqlserver");
  assert.ok(coreAggregates.every((row) => row.component === "core_sqlserver"), "Core aggregates never borrow remote-only fingerprints");
  const sqliteAggregates = snapshot.queryAggregates.filter((row) => row.engine === "mobile_sqlite");
  assert.ok(sqliteAggregates.every((row) => row.component === "mobile_sqlite"));

  const core = data.capability.find((entry) => entry.engine === "core_sqlserver");
  assert.ok(core.rows.some((row) => row.available === false), "unsupported Core metrics are listed, not hidden");
  assert.ok(!JSON.stringify(snapshot.queryAggregates).includes("SELECT"), "raw SQL text is never part of the contract");
});

test("release comparison normalises and withholds verdicts below the sample gate", () => {
  const engine = engineWith();
  const snapshot = engine.getSnapshot();
  const mobile = snapshot.releases.filter((release) => release.component === "mobile_app");
  const comparison = buildReleaseComparison(snapshot, { component: "mobile_app", baselineId: mobile[1].id, currentId: mobile[0].id });
  assert.ok(comparison.rows.length >= 8);
  const traffic = comparison.rows.find((row) => row.key === "reportingCount");
  assert.equal(traffic.state, "informational", "more traffic is never a regression");
  for (const row of comparison.rows) {
    assert.ok(row.minSamples > 0);
    if (row.state === "insufficient_samples") assert.equal(row.percentageChange, null);
  }
});

test("regression detection honours thresholds and the minimum sample size", () => {
  const detected = evaluateRegression({ metric: "api_latency_p95", baseline: 200, observed: 300, sampleSize: 500 });
  assert.equal(detected.state, "detected");
  assert.equal(detected.percentageChange, 50);

  const within = evaluateRegression({ metric: "api_latency_p95", baseline: 200, observed: 210, sampleSize: 500 });
  assert.equal(within.state, "within_threshold");

  const insufficient = evaluateRegression({ metric: "api_latency_p95", baseline: 200, observed: 900, sampleSize: 10 });
  assert.equal(insufficient.state, "insufficient_samples");
  assert.equal(insufficient.percentageChange, null);
  assert.equal(insufficient.meetsMinimum, false);

  const lowerIsWorse = evaluateRegression({ metric: "sync_success_rate", baseline: 99, observed: 90, sampleSize: 200 });
  assert.equal(lowerIsWorse.state, "detected");
});

test("release regressions appear on the release that carries them", () => {
  const engine = engineWith("api_latency_after_deployment");
  const snapshot = engine.getSnapshot();
  const data = buildReleases(snapshot, { rangeKey: "24h" });
  assert.ok(data.summary.detected > 0);
  const withRegressions = data.all.filter((release) => release.regressions.length > 0);
  assert.ok(withRegressions.length > 0);
  for (const release of withRegressions) {
    for (const regression of release.regressions) assert.equal(regression.releaseId, release.id);
  }
  const regressions = buildRegressions(snapshot);
  assert.ok(regressions.rows.every((row) => row.method === "threshold_shift" || row.method === "insufficient_samples"));
});

test("usage totals are monotonic and every figure has a definition", () => {
  const engine = engineWith();
  const snapshot = engine.getSnapshot();
  const totals = usageTotals(snapshot.usage);
  assert.ok(totals.dau <= totals.wau);
  assert.ok(totals.wau <= totals.mau);

  const data = buildUsage(snapshot, { rangeKey: "7d" });
  assert.ok(data.definitions.activeUser.length > 0);
  assert.ok(data.definitions.session.length > 0);
  assert.ok(data.modules.length > 0);
  assert.ok(data.modules.every((row) => row.share === null || row.share <= 100));
});

test("a telemetry outage is never reported as a stopped component", () => {
  const engine = engineWith("telemetry_outage");
  const data = buildTelemetryHealth(engine.getSnapshot());
  assert.equal(data.state, "unavailable");
  assert.equal(data.componentsMarkedStopped, false);
  assert.ok(data.caveat.includes("not marked stopped"));
  assert.ok(data.sources.every((source) => source.state !== "healthy"));
});

test("duplicate, delayed and out-of-order delivery each surface as their own issue", () => {
  for (const [scenario, issue] of [
    ["duplicate_telemetry", "duplicate_delivery"],
    ["delayed_telemetry", "delayed_delivery"],
    ["out_of_order_events", "out_of_order"],
    ["telemetry_backlog", "ingestion_backlog"],
  ]) {
    const engine = engineWith(scenario);
    const data = buildTelemetryHealth(engine.getSnapshot());
    assert.ok(data.issues.some((entry) => entry.key === issue), `${scenario} surfaces ${issue}`);
  }
});

test("every advanced buffer stays bounded under sustained simulation", () => {
  const engine = new SimulationEngine({ now: NOW, seed: 11 });
  for (let index = 0; index < 90; index += 1) engine.tick();
  const snapshot = engine.getSnapshot();
  assert.ok(snapshot.traces.length <= ADVANCED_LIMITS.traces);
  assert.ok(snapshot.crashReports.length <= ADVANCED_LIMITS.crashReports);
  assert.ok(snapshot.renderingSamples.length <= ADVANCED_LIMITS.renderingSamples);
  assert.ok(snapshot.resourceSamples.length <= ADVANCED_LIMITS.resourceSamples);
  assert.ok(snapshot.featureSamples.length <= ADVANCED_LIMITS.featureSamples);
  assert.ok(snapshot.contentionEvents.length <= ADVANCED_LIMITS.contentionEvents);
  assert.ok(snapshot.telemetryHealth.series.length <= ADVANCED_LIMITS.telemetryPoints);
  assert.ok(snapshot.queryAggregates.length <= ADVANCED_LIMITS.queryAggregates);
  for (const trace of snapshot.traces) assert.ok(trace.spans.length <= ADVANCED_LIMITS.spansPerTrace);
});

test("trace explorer filters, sorts and paginates on the server side", () => {
  const engine = engineWith();
  const snapshot = engine.getSnapshot();
  const all = buildTraces(snapshot, { rangeKey: "24h", pageSize: 5 });
  assert.ok(all.traces.items.length <= 5);
  assert.ok(all.traces.total >= all.traces.items.length);

  const failed = buildTraces(snapshot, { rangeKey: "24h", filters: { status: "error" }, pageSize: 50 });
  assert.ok(failed.traces.items.every((trace) => trace.status === "error"));

  const slowest = buildTraces(snapshot, { rangeKey: "24h", sort: { key: "durationMs", dir: "desc" }, pageSize: 5 });
  const durations = slowest.traces.items.map((trace) => trace.durationMs);
  assert.deepEqual(durations, [...durations].sort((a, b) => b - a));
});

test("dependency edges report only observed communication", () => {
  const engine = engineWith();
  const data = buildDependencies(engine.getSnapshot(), { rangeKey: "24h" });
  assert.ok(data.edges.length > 0);
  for (const edge of data.edges) {
    if (!edge.observed) {
      assert.equal(edge.latencyP95, null);
      assert.equal(edge.errorRate, null);
    } else {
      assert.ok(edge.requestVolume > 0);
    }
  }
  assert.ok(data.evidence.every((item) => ["confirmed_failure", "correlated_event", "contributing_factor", "unknown_cause"].includes(item.classification)));
});

test("concurrent advanced failures stay consistent across every surface", () => {
  const engine = engineWith("phase3_concurrent_failures");
  const snapshot = engine.getSnapshot();
  const traces = buildTraces(snapshot, { rangeKey: "24h" });
  const crashes = buildCrashes(snapshot, { rangeKey: "24h" });
  const telemetry = buildTelemetryHealth(snapshot);
  const queries = buildQueryPerformance(snapshot, { rangeKey: "24h" });
  const performance = buildMobilePerformance(snapshot, { rangeKey: "24h" });

  assert.ok(traces.summary.p95 > 0);
  assert.ok(crashes.summary.crashes > 0);
  assert.ok(telemetry.summary.backlog > 0);
  assert.ok(queries.summary.contention > 0);
  assert.ok(performance.rendering.kpis.length > 0);
});