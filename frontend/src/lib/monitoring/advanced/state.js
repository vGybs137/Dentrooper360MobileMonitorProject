import { annotateReleases, buildRegressions, createReleases, tickReleases } from "./releases.js";
import { initTraces, tickTraces } from "./traces.js";
import { initCrashes, tickCrashes } from "./crashes.js";
import { initPerformance, tickPerformance } from "./performance.js";
import { initUsage, tickUsage } from "./usage.js";
import { initTelemetry, tickTelemetry } from "./telemetry.js";

/**
 * Phase 3 orchestration.
 *
 * Like the Phase 2 observability module, this is the only writer of advanced
 * state. The engine calls these hooks in reset, tick, scenario and backfill, and
 * spreads the snapshot into the one snapshot every surface reads.
 */

/**
 * Scenario → flags. Each module reads only the flags it owns, so one scenario
 * changes traces, crashes, performance, releases, usage and the pipeline
 * together without any module inventing its own copy of the event.
 */
const SCENARIO_FLAGS = {
  slow_distributed_request: { slow_distributed_request: true },
  failed_database_span: { failed_database_span: true },
  incomplete_distributed_trace: { incomplete_distributed_trace: true, incompleteDistributedTrace: true },
  parallel_span_execution: { parallel_span_execution: true, parallelSpanExecution: true },
  native_android_crash: { native_android_crash: true, nativeAndroidCrash: true },
  native_ios_crash: { native_ios_crash: true, nativeIosCrash: true },
  delayed_crash_report: { delayed_crash_report: true, delayedCrashReport: true },
  unsymbolicated_crash: { unsymbolicated_crash: true, unsymbolicatedCrash: true },
  release_crash_increase: { release_crash_increase: true, releaseCrashIncrease: true },
  memory_pressure: { memory_pressure: true, memoryPressure: true },
  calendar_scroll_regression: { calendar_scroll_regression: true, calendarScrollRegression: true },
  startup_regression: { startup_regression: true, startupRegression: true },
  database_blocking: { database_blocking: true, databaseBlocking: true },
  connection_pool_exhaustion: { connection_pool_exhaustion: true, connectionPoolExhaustion: true },
  query_performance_regression: { query_performance_regression: true, queryPerformanceRegression: true },
  api_latency_after_deployment: { api_latency_after_deployment: true, apiLatencyAfterDeployment: true },
  service_version_sync_failure: { service_version_sync_failure: true, serviceVersionSyncFailure: true },
  adoption_increase: { adoption_increase: true, adoptionIncrease: true },
  telemetry_backlog: { telemetry_backlog: true, telemetryBacklog: true },
  duplicate_telemetry: { duplicate_telemetry: true, duplicateTelemetry: true },
  delayed_telemetry: { delayed_telemetry: true, delayedTelemetry: true },
  telemetry_outage: { telemetry_outage: true, telemetryOutage: true },
  out_of_order_events: { out_of_order_events: true, outOfOrderEvents: true },
  insufficient_samples: { insufficient_samples: true, insufficientSamples: true },
  phase3_concurrent_failures: {
    phase3_concurrent_failures: true,
    phase3ConcurrentFailures: true,
    memoryPressure: true,
    calendarScrollRegression: true,
    databaseBlocking: true,
    telemetryBacklog: true,
    releaseCrashIncrease: true,
    apiLatencyAfterDeployment: true,
  },
};

export function initAdvanced(engine, now) {
  engine.advanced = {
    flags: {},
    ticks: 0,
    traces: [],
    workflows: [],
    crashReports: [],
    rendering: [],
    resources: [],
    features: [],
    queryAggregates: [],
    contention: [],
    dbEfficiency: [],
    releases: createReleases(engine, now),
    regressions: [],
    usage: null,
    telemetry: null,
    traceSeq: 0,
    spanSeq: 0,
    workflowSeq: 0,
    crashSeq: 0,
    renderSeq: 0,
    resourceSeq: 0,
    featureSeq: 0,
    querySeq: 0,
    contentionSeq: 0,
  };

  initTraces(engine, now);
  initCrashes(engine, now);
  initPerformance(engine, now);
  initUsage(engine, now);
  initTelemetry(engine, now);
  engine.advanced.regressions = buildRegressions(engine, now);
  annotateReleases(engine);
}

export function tickAdvanced(engine, random) {
  const advanced = engine.advanced;
  if (!advanced) return;
  advanced.ticks += 1;

  tickTraces(engine, random);
  tickCrashes(engine, random);
  tickPerformance(engine, random);
  tickReleases(engine, random);
  tickUsage(engine, random);
  tickTelemetry(engine, random);

  if (advanced.ticks % 6 === 0) {
    advanced.regressions = buildRegressions(engine, engine.clock);
    annotateReleases(engine);
  }
}

export function applyAdvancedScenario(engine, key) {
  if (!engine.advanced) return;
  engine.advanced.flags = SCENARIO_FLAGS[key] ?? {};
  engine.advanced.regressions = buildRegressions(engine, engine.clock);
  annotateReleases(engine);
}

export function advancedSnapshot(engine) {
  const advanced = engine.advanced;
  if (!advanced) {
    return {
      traces: [],
      workflows: [],
      crashReports: [],
      renderingSamples: [],
      resourceSamples: [],
      featureSamples: [],
      queryAggregates: [],
      contentionEvents: [],
      dbEfficiency: [],
      releases: [],
      regressions: [],
      usage: null,
      telemetryHealth: null,
      advancedFlags: {},
    };
  }
  return {
    traces: advanced.traces,
    workflows: advanced.workflows,
    crashReports: advanced.crashReports,
    renderingSamples: advanced.rendering,
    resourceSamples: advanced.resources,
    featureSamples: advanced.features,
    queryAggregates: advanced.queryAggregates,
    contentionEvents: advanced.contention,
    dbEfficiency: advanced.dbEfficiency ?? [],
    releases: advanced.releases,
    regressions: advanced.regressions,
    usage: advanced.usage,
    telemetryHealth: advanced.telemetry,
    advancedFlags: advanced.flags,
  };
}