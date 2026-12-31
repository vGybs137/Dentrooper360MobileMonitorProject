import { CHART_COLORS } from "../../chart-theme.js";
import { formatNumber, formatPercent } from "../../format.js";
import {
  CAUSALITY,
  CAUSALITY_LABEL,
  DEPENDENCY_PAIRS,
  HEALTH,
  SPAN_COMPONENT,
  SPAN_COMPONENT_LABEL,
  TRACE_KIND,
  TRACE_KIND_LABEL,
  TRACE_OPERATIONS,
  TRACE_STATUS,
  TRACE_STATUS_LABEL,
  getRange,
} from "../contracts.js";
import { percentileOf } from "../advanced/performance.js";
import { buildSpanTree, flattenTree, hasParallelSpans, maxConcurrency, selfTime, traceCoverage, traceWindow } from "../trace-model.js";
import { countBy, distribution, queryList, telemetryBlock, windowFor } from "./shared.js";

const STATUS_COLORS = {
  [TRACE_STATUS.OK]: CHART_COLORS.green,
  [TRACE_STATUS.ERROR]: CHART_COLORS.red,
  [TRACE_STATUS.INCOMPLETE]: CHART_COLORS.amber,
};

const COMPONENT_COLORS = {
  [SPAN_COMPONENT.MOBILE_APP]: CHART_COLORS.blue,
  [SPAN_COMPONENT.MOBILE_DB]: CHART_COLORS.cyan,
  [SPAN_COMPONENT.BACKEND_API]: CHART_COLORS.teal,
  [SPAN_COMPONENT.SYNC_ENGINE]: CHART_COLORS.violet,
  [SPAN_COMPONENT.REMOTE_DB]: CHART_COLORS.amber,
  [SPAN_COMPONENT.WINDOWS_SERVICE]: CHART_COLORS.green,
  [SPAN_COMPONENT.CORE_DB]: CHART_COLORS.red,
};

function durationBand(durationMs) {
  if (durationMs < 250) return "under_250";
  if (durationMs < 1_000) return "250_1000";
  if (durationMs < 3_000) return "1000_3000";
  return "over_3000";
}

const BAND_LABEL = {
  under_250: "Under 250 ms",
  "250_1000": "250 – 1,000 ms",
  "1000_3000": "1 – 3 s",
  over_3000: "Over 3 s",
};

function trendFor(traces, range) {
  const buckets = new Map();
  for (const trace of traces) {
    const t = Math.floor(trace.startedAt / (range.bucketMinutes * 60_000)) * range.bucketMinutes * 60_000;
    const entry = buckets.get(t) ?? { t, traces: 0, errors: 0, durations: [] };
    entry.traces += 1;
    if (trace.status === TRACE_STATUS.ERROR) entry.errors += 1;
    entry.durations.push(trace.durationMs);
    buckets.set(t, entry);
  }
  return [...buckets.values()]
    .sort((a, b) => a.t - b.t)
    .map((entry) => ({
      t: entry.t,
      traces: entry.traces,
      errors: entry.errors,
      p50: Math.round(percentileOf(entry.durations, 50) ?? 0),
      p95: Math.round(percentileOf(entry.durations, 95) ?? 0),
    }));
}

export function buildTraces(
  snapshot,
  { rangeKey, customerId = null, filters = {}, sort = { key: "startedAt", dir: "desc" }, page = 1, pageSize = 15, realNow = Date.now(), staleAfterMs = 180_000 } = {},
) {
  const range = getRange(rangeKey);
  const { from, to } = windowFor(range, snapshot.clock);
  const telemetry = telemetryBlock(snapshot, { realNow, staleAfterMs });

  const scoped = (snapshot.traces ?? []).filter(
    (trace) => trace.startedAt >= from && trace.startedAt <= to && (!customerId || trace.customerId === customerId),
  );

  const rows = queryList(scoped, {
    filters: [
      filters.status ? (trace) => trace.status === filters.status : null,
      filters.operation ? (trace) => trace.operationKey === filters.operation : null,
      filters.component ? (trace) => trace.originComponent === filters.component : null,
      filters.kind ? (trace) => trace.kind === filters.kind : null,
      filters.version ? (trace) => trace.appVersion === filters.version : null,
      filters.durationBand ? (trace) => durationBand(trace.durationMs) === filters.durationBand : null,
      filters.failedOnly ? (trace) => trace.failedSpans > 0 : null,
    ].filter(Boolean),
    search: filters.search ?? "",
    searchFields: ["traceId", "operation", "correlationId", "workflowId", "customerId", "deviceId"],
    sort,
    sorters: { spanCount: "spanCount", failedSpans: "failedSpans", durationMs: "durationMs", startedAt: "startedAt", operation: "operation" },
    page,
    pageSize,
  });

  const durations = scoped.map((trace) => trace.durationMs);
  const failed = scoped.filter((trace) => trace.status === TRACE_STATUS.ERROR).length;
  const incomplete = scoped.filter((trace) => trace.status === TRACE_STATUS.INCOMPLETE).length;
  const p95 = Math.round(percentileOf(durations, 95) ?? 0);
  const average = durations.length > 0 ? Math.round(durations.reduce((sum, value) => sum + value, 0) / durations.length) : 0;
  const errorRate = scoped.length > 0 ? (failed / scoped.length) * 100 : null;
  const runningWorkflows = (snapshot.workflows ?? []).filter((workflow) => workflow.status === "running").length;

  const operationMix = distribution(
    countBy(scoped, (trace) => trace.operationKey),
    (key) => TRACE_OPERATIONS.find((entry) => entry.key === key)?.label ?? key,
    () => CHART_COLORS.blue,
  );
  const statusMix = distribution(
    countBy(scoped, (trace) => trace.status),
    (key) => TRACE_STATUS_LABEL[key] ?? key,
    (key) => STATUS_COLORS[key] ?? CHART_COLORS.slate,
  );
  const componentMix = distribution(
    countBy(
      scoped.flatMap((trace) => trace.components.map((component) => ({ component }))),
      (entry) => entry.component,
    ),
    (key) => SPAN_COMPONENT_LABEL[key] ?? key,
    (key) => COMPONENT_COLORS[key] ?? CHART_COLORS.slate,
  );
  const errorCodes = distribution(
    countBy(
      scoped.flatMap((trace) => trace.errorCodes.map((code) => ({ code }))),
      (entry) => entry.code,
    ),
    (key) => key,
    () => CHART_COLORS.red,
  );

  const slowest = [...scoped].sort((a, b) => b.durationMs - a.durationMs).slice(0, 5);

  const kpis = [
    { id: "traces", label: "Traces", value: scoped.length, display: formatNumber(scoped.length), context: `${range.label} window`, tooltip: "Completed operations with at least one captured span." },
    {
      id: "error_rate",
      label: "Failed traces",
      value: errorRate,
      display: errorRate === null ? "No samples" : formatPercent(errorRate, 1),
      context: `${formatNumber(failed)} of ${formatNumber(scoped.length)}`,
      state: errorRate === null ? HEALTH.UNKNOWN : errorRate > 5 ? HEALTH.UNHEALTHY : errorRate > 1 ? HEALTH.DEGRADED : HEALTH.HEALTHY,
      tooltip: "Traces containing at least one failed span, divided by all traces in the window.",
    },
    { id: "p95", label: "P95 duration", value: p95, display: `${formatNumber(p95)} ms`, context: `Average ${formatNumber(average)} ms`, state: p95 > 4_000 ? HEALTH.DEGRADED : HEALTH.HEALTHY, tooltip: "95th percentile of trace wall-clock duration, from the trace's earliest start to its latest span end." },
    { id: "incomplete", label: "Partially captured", value: incomplete, display: formatNumber(incomplete), context: "Spans dropped by sampling", state: incomplete > 0 ? HEALTH.DEGRADED : HEALTH.HEALTHY, tooltip: "Traces where spans are missing. Missing spans are never reconstructed." },
    { id: "workflows", label: "Running workflows", value: runningWorkflows, display: formatNumber(runningWorkflows), context: `${(snapshot.workflows ?? []).length} tracked`, tooltip: "Long-running operations that correlate several individual traces." },
  ];

  return {
    generatedAt: snapshot.clock,
    simulated: snapshot.simulated,
    range: { key: range.key, label: range.label, from, to, bucketMinutes: range.bucketMinutes },
    scope: { customerId },
    telemetry,
    kpis,
    summary: { total: scoped.length, failed, incomplete, errorRate, p95, average, runningWorkflows },
    charts: { operationMix, statusMix, componentMix, errorCodes, trend: trendFor(scoped, range), slowest },
    traces: rows,
    workflows: (snapshot.workflows ?? []).slice(0, 12),
    facets: {
      statuses: Object.values(TRACE_STATUS).map((status) => ({ value: status, label: TRACE_STATUS_LABEL[status] })),
      operations: TRACE_OPERATIONS.map((entry) => ({ value: entry.key, label: entry.label })),
      components: Object.values(SPAN_COMPONENT).map((component) => ({ value: component, label: SPAN_COMPONENT_LABEL[component] })),
      kinds: Object.values(TRACE_KIND).map((kind) => ({ value: kind, label: TRACE_KIND_LABEL[kind] })),
      durations: Object.entries(BAND_LABEL).map(([value, label]) => ({ value, label })),
      versions: [...new Set(scoped.map((trace) => trace.appVersion).filter(Boolean))].map((version) => ({ value: version, label: version })),
    },
  };
}

/** Trace drill-down: hierarchy, geometry, gaps and every related record. */
export function buildTraceDetail(snapshot, traceId, { rangeKey = "24h" } = {}) {
  const trace = (snapshot.traces ?? []).find((entry) => entry.traceId === traceId) ?? null;
  if (!trace) return null;

  const roots = buildSpanTree(trace.spans);
  const rows = flattenTree(roots).map((row) => ({ ...row, selfMs: Math.round(selfTime(row)) }));
  const window = traceWindow(trace.spans);
  const coverage = traceCoverage(trace.spans, window.durationMs);
  const parallel = hasParallelSpans(roots);
  const concurrency = maxConcurrency(trace.spans);

  const logs = (snapshot.logs ?? []).filter((entry) => entry.correlationId === trace.correlationId).slice(0, 8);
  const events = (snapshot.events ?? []).filter((event) => event.correlationId === trace.correlationId).slice(0, 8);
  const requests = (snapshot.apiRequests ?? []).filter((request) => request.correlationId === trace.correlationId).slice(0, 8);
  const crashes = (snapshot.crashReports ?? []).filter((report) => report.correlationId === trace.correlationId).slice(0, 5);
  const workflow = (snapshot.workflows ?? []).find((entry) => entry.id === trace.workflowId) ?? null;
  const release = (snapshot.releases ?? []).find((entry) => entry.version === trace.appVersion) ?? null;
  const customer = (snapshot.customers ?? []).find((entry) => entry.id === trace.customerId) ?? null;
  const device = (snapshot.devices ?? []).find((entry) => entry.id === trace.deviceId) ?? null;

  return {
    trace,
    rows,
    roots,
    geometry: {
      durationMs: window.durationMs,
      spanCount: trace.spans.length,
      parallel,
      concurrency,
      instrumentedMs: Math.round(coverage.instrumentedMs),
      coveragePct: coverage.coveragePct,
      gaps: coverage.gaps,
      sumOfSpansMs: trace.spans.reduce((sum, span) => sum + span.durationMs, 0),
    },
    related: { logs, events, requests, crashes, workflow, release, customer, device },
    rangeKey,
  };
}

/** Observed component-to-component communication. */
export function buildDependencies(snapshot, { rangeKey = "24h" } = {}) {
  const range = getRange(rangeKey);
  const { from, to } = windowFor(range, snapshot.clock);
  const traces = (snapshot.traces ?? []).filter((trace) => trace.startedAt >= from && trace.startedAt <= to);

  const byId = new Map();
  for (const trace of traces) for (const span of trace.spans) byId.set(`${trace.traceId}:${span.spanId}`, span);

  const edges = DEPENDENCY_PAIRS.map((pair) => {
    const samples = [];
    let failed = 0;
    for (const trace of traces) {
      for (const span of trace.spans) {
        if (span.component !== pair.to) continue;
        const parent = span.parentSpanId ? byId.get(`${trace.traceId}:${span.parentSpanId}`) : null;
        if (!parent || parent.component !== pair.from) continue;
        samples.push(span.durationMs);
        if (span.status === "error") failed += 1;
      }
    }
    return {
      id: `${pair.from}->${pair.to}`,
      from: pair.from,
      to: pair.to,
      fromLabel: SPAN_COMPONENT_LABEL[pair.from],
      toLabel: SPAN_COMPONENT_LABEL[pair.to],
      protocol: pair.protocol,
      requestVolume: samples.length,
      latencyP95: samples.length > 0 ? Math.round(percentileOf(samples, 95) ?? 0) : null,
      errorRate: samples.length > 0 ? (failed / samples.length) * 100 : null,
      observed: samples.length > 0,
      state:
        samples.length === 0
          ? HEALTH.UNKNOWN
          : failed / samples.length > 0.05
            ? HEALTH.UNHEALTHY
            : failed / samples.length > 0.01
              ? HEALTH.DEGRADED
              : HEALTH.HEALTHY,
    };
  });

  const nodes = Object.values(SPAN_COMPONENT).map((component) => {
    const spans = traces.flatMap((trace) => trace.spans.filter((span) => span.component === component));
    const failed = spans.filter((span) => span.status === "error").length;
    const durations = spans.map((span) => span.durationMs);
    return {
      component,
      label: SPAN_COMPONENT_LABEL[component],
      spanCount: spans.length,
      latencyP95: durations.length > 0 ? Math.round(percentileOf(durations, 95) ?? 0) : null,
      errorRate: spans.length > 0 ? (failed / spans.length) * 100 : null,
      state: spans.length === 0 ? HEALTH.UNKNOWN : failed / spans.length > 0.05 ? HEALTH.UNHEALTHY : failed / spans.length > 0.01 ? HEALTH.DEGRADED : HEALTH.HEALTHY,
    };
  });

  return {
    generatedAt: snapshot.clock,
    range: { key: range.key, from, to },
    nodes,
    edges,
    observedEdges: edges.filter((edge) => edge.observed).length,
    evidence: buildFailureEvidence(snapshot, traces),
  };
}

/**
 * Failure evidence, classified by what was actually observed. Correlation is
 * labelled as correlation and never presented as proof of causation, and no
 * conclusion is generated for an unexplained failure.
 */
export function buildFailureEvidence(snapshot, traces) {
  const failingComponents = new Map();
  for (const trace of traces) {
    for (const span of trace.spans) {
      if (span.status !== "error") continue;
      const entry = failingComponents.get(span.component) ?? { component: span.component, failures: 0, codes: new Set(), traces: [] };
      entry.failures += 1;
      if (span.errorCode) entry.codes.add(span.errorCode);
      if (entry.traces.length < 3) entry.traces.push(trace.traceId);
      failingComponents.set(span.component, entry);
    }
  }

  const items = [];
  for (const entry of failingComponents.values()) {
    const relatedEvents = (snapshot.events ?? [])
      .filter((event) => event.component === entry.component)
      .slice(0, 3);
    const regressions = (snapshot.regressions ?? []).filter((regression) => regression.state === "detected" && regression.component === entry.component);

    items.push({
      id: `evidence_${entry.component}`,
      component: entry.component,
      label: SPAN_COMPONENT_LABEL[entry.component] ?? entry.component,
      classification: CAUSALITY.CONFIRMED_FAILURE,
      classificationLabel: CAUSALITY_LABEL[CAUSALITY.CONFIRMED_FAILURE],
      summary: `${entry.failures} failed span${entry.failures === 1 ? "" : "s"} in ${entry.traces.length} trace${entry.traces.length === 1 ? "" : "s"}`,
      evidence: [...entry.codes].map((code) => `Span error code ${code}`),
      related: { events: relatedEvents.map((event) => event.id), traces: entry.traces, regressions: regressions.map((regression) => regression.id) },
    });

    const correlated = (snapshot.events ?? []).filter((event) => event.component === entry.component && event.severity !== "information").slice(0, 2);
    if (correlated.length > 0) {
      items.push({
        id: `correlated_${entry.component}`,
        component: entry.component,
        label: SPAN_COMPONENT_LABEL[entry.component] ?? entry.component,
        classification: CAUSALITY.CORRELATED_EVENT,
        classificationLabel: CAUSALITY_LABEL[CAUSALITY.CORRELATED_EVENT],
        summary: `${correlated.length} event${correlated.length === 1 ? "" : "s"} recorded at the same time`,
        evidence: correlated.map((event) => `${event.eventType} · ${event.message}`),
        related: { events: correlated.map((event) => event.id), traces: entry.traces, regressions: [] },
      });
    }

    if (regressions.length > 0) {
      items.push({
        id: `contributing_${entry.component}`,
        component: entry.component,
        label: SPAN_COMPONENT_LABEL[entry.component] ?? entry.component,
        classification: CAUSALITY.CONTRIBUTING_FACTOR,
        classificationLabel: CAUSALITY_LABEL[CAUSALITY.CONTRIBUTING_FACTOR],
        summary: `${regressions.length} performance regression${regressions.length === 1 ? "" : "s"} detected on the same component`,
        evidence: regressions.map((regression) => `${regression.metric}: ${Math.round(regression.percentageChange ?? 0)}% change`),
        related: { events: [], traces: entry.traces, regressions: regressions.map((regression) => regression.id) },
      });
    }

    if (entry.codes.size === 0 && correlated.length === 0 && regressions.length === 0) {
      items.push({
        id: `unknown_${entry.component}`,
        component: entry.component,
        label: SPAN_COMPONENT_LABEL[entry.component] ?? entry.component,
        classification: CAUSALITY.UNKNOWN_CAUSE,
        classificationLabel: CAUSALITY_LABEL[CAUSALITY.UNKNOWN_CAUSE],
        summary: "A failed span exists but no cause was identified",
        evidence: ["No error code, related event or regression matched"],
        related: { events: [], traces: entry.traces, regressions: [] },
      });
    }
  }

  return items;
}