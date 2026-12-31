import { CHART_COLORS } from "../../chart-theme.js";
import { formatNumber, formatPercent } from "../../format.js";
import {
  HEALTH,
  REGRESSION_METRIC,
  REGRESSION_STATE,
  RELEASE_COMPONENT,
  RELEASE_COMPONENT_LABEL,
  RELEASE_STATUS,
  getRange,
  regressionRule,
} from "../contracts.js";
import { groupCrashes } from "./crashes.js";
import { countBy, distribution, queryList, telemetryBlock, windowFor } from "./shared.js";

const COMPONENT_COLORS = {
  [RELEASE_COMPONENT.MOBILE]: CHART_COLORS.blue,
  [RELEASE_COMPONENT.BACKEND]: CHART_COLORS.teal,
  [RELEASE_COMPONENT.WINDOWS_SERVICE]: CHART_COLORS.violet,
  [RELEASE_COMPONENT.DATABASE_SCHEMA]: CHART_COLORS.amber,
};

function regressionById(snapshot, id) {
  return (snapshot.regressions ?? []).find((regression) => regression.id === id) ?? null;
}

export function buildReleases(
  snapshot,
  { rangeKey, filters = {}, sort = { key: "component", dir: "asc" }, page = 1, pageSize = 12, realNow = Date.now(), staleAfterMs = 180_000 } = {},
) {
  const range = getRange(rangeKey);
  const { from, to } = windowFor(range, snapshot.clock);
  const telemetry = telemetryBlock(snapshot, { realNow, staleAfterMs });
  const releases = (snapshot.releases ?? []).map((release) => ({
    ...release,
    componentLabel: RELEASE_COMPONENT_LABEL[release.component] ?? release.component,
    regressions: (release.knownRegressions ?? []).map((id) => regressionById(snapshot, id)).filter(Boolean),
  }));

  const rows = queryList(releases, {
    filters: [
      filters.component ? (release) => release.component === filters.component : null,
      filters.status ? (release) => release.status === filters.status : null,
    ].filter(Boolean),
    search: filters.search ?? "",
    searchFields: ["version", "build", "componentLabel"],
    sort,
    sorters: { component: "component", version: "version", reportingCount: "reportingCount", errorRate: "errorRate", crashFreeSessions: "crashFreeSessions" },
    page,
    pageSize,
  });

  const regressions = snapshot.regressions ?? [];
  const detected = regressions.filter((regression) => regression.state === REGRESSION_STATE.DETECTED);
  const insufficient = regressions.filter((regression) => regression.state === REGRESSION_STATE.INSUFFICIENT);
  const mobileCurrent = releases.find((release) => release.component === RELEASE_COMPONENT.MOBILE && release.status === RELEASE_STATUS.CURRENT);

  const kpis = [
    {
      id: "current_adoption",
      label: "Current mobile adoption",
      value: mobileCurrent?.adoptionPct ?? null,
      display: mobileCurrent ? formatPercent(mobileCurrent.adoptionPct, 1) : "Unknown",
      context: mobileCurrent ? `Version ${mobileCurrent.version} · ${formatNumber(mobileCurrent.reportingCount)} devices` : "No release reported",
      state: mobileCurrent ? HEALTH.HEALTHY : HEALTH.UNKNOWN,
      tooltip: "Share of reporting devices on the newest mobile release.",
    },
    { id: "releases", label: "Releases tracked", value: releases.length, display: formatNumber(releases.length), context: `${Object.keys(RELEASE_COMPONENT_LABEL).length} components`, tooltip: "Mobile, backend, Windows service and database schema releases under observation." },
    {
      id: "regressions",
      label: "Detected regressions",
      value: detected.length,
      display: formatNumber(detected.length),
      context: `${insufficient.length} awaiting samples`,
      state: detected.length > 0 ? HEALTH.UNHEALTHY : HEALTH.HEALTHY,
      tooltip: "Threshold shifts above the rule's minimum sample size. Correlation, not proof of causation.",
    },
    {
      id: "crash_free",
      label: "Crash-free sessions",
      value: mobileCurrent?.crashFreeSessions ?? null,
      display: mobileCurrent ? formatPercent(mobileCurrent.crashFreeSessions, 2) : "Unknown",
      context: mobileCurrent ? `${mobileCurrent.version}` : "No release",
      state: mobileCurrent ? (mobileCurrent.crashFreeSessions < 98 ? HEALTH.UNHEALTHY : mobileCurrent.crashFreeSessions < 99.5 ? HEALTH.DEGRADED : HEALTH.HEALTHY) : HEALTH.UNKNOWN,
      tooltip: "Sessions without a native crash on the current mobile release.",
    },
  ];

  return {
    generatedAt: snapshot.clock,
    simulated: snapshot.simulated,
    range: { key: range.key, label: range.label, from, to, bucketMinutes: range.bucketMinutes },
    telemetry,
    kpis,
    summary: { total: releases.length, detected: detected.length, insufficient: insufficient.length },
    releases: rows,
    all: releases,
    regressions: {
      detected,
      insufficient,
      within: regressions.filter((regression) => regression.state === REGRESSION_STATE.WITHIN),
    },
    charts: {
      adoption: distribution(
        countBy(releases.filter((release) => release.component === RELEASE_COMPONENT.MOBILE), (release) => release.version),
        (key) => key,
        () => CHART_COLORS.blue,
      ),
      errorRate: releases
        .filter((release) => release.component !== RELEASE_COMPONENT.DATABASE_SCHEMA)
        .map((release) => ({ key: `${release.component}:${release.version}`, label: `${release.componentLabel} ${release.version}`, count: Math.round((release.errorRate ?? 0) * 100), color: COMPONENT_COLORS[release.component] ?? CHART_COLORS.slate })),
      crashFree: releases
        .filter((release) => release.component === RELEASE_COMPONENT.MOBILE)
        .map((release) => ({ key: release.version, label: release.version, count: Math.round((release.crashFreeSessions ?? 0) * 100), color: CHART_COLORS.green })),
      startup: releases
        .filter((release) => release.component === RELEASE_COMPONENT.MOBILE)
        .map((release) => ({ key: release.version, label: release.version, count: Math.round(release.startupP95 ?? 0), color: CHART_COLORS.amber })),
    },
    facets: {
      components: Object.entries(RELEASE_COMPONENT_LABEL).map(([value, label]) => ({ value, label })),
      statuses: Object.entries(RELEASE_STATUS).map(([key, value]) => ({ value, label: key.charAt(0) + key.slice(1).toLowerCase() })),
    },
  };
}

const COMPARISON_METRICS = [
  { key: "errorRate", label: "Error rate", unit: "%", direction: "lower_is_worse" },
  { key: "apiLatencyP95", label: "API P95 latency", unit: "ms", direction: "higher_is_worse" },
  { key: "syncDurationP95", label: "Synchronization P95", unit: "ms", direction: "higher_is_worse" },
  { key: "syncSuccessRate", label: "Synchronization success", unit: "%", direction: "lower_is_worse" },
  { key: "crashFreeSessions", label: "Crash-free sessions", unit: "%", direction: "lower_is_worse" },
  { key: "startupP95", label: "Mobile startup P95", unit: "ms", direction: "higher_is_worse" },
  { key: "dbQueryP95", label: "Database P95 query", unit: "ms", direction: "higher_is_worse" },
  { key: "reportingCount", label: "Reporting devices / instances", unit: "", direction: "higher_is_worse", informational: true },
];

/**
 * Release comparison. Every row states its sample size, and a release with more
 * traffic is never called worse for that reason alone: the metrics are rates and
 * percentiles over explicit denominators.
 */
export function buildReleaseComparison(snapshot, { component, baselineId, currentId }) {
  const releases = (snapshot.releases ?? []).filter((release) => release.component === component);
  if (releases.length === 0) return null;
  const current = releases.find((release) => release.id === currentId) ?? releases[0];
  const baseline = releases.find((release) => release.id === baselineId) ?? releases.find((release) => release.id !== current.id) ?? releases[0];

  const rows = COMPARISON_METRICS.map((metric) => {
    const rule = regressionRule(metric.key);
    const minSamples = rule?.minSamples ?? 30;
    const baselineValue = baseline[metric.key];
    const currentValue = current[metric.key];
    const usable = Number.isFinite(baselineValue) && Number.isFinite(currentValue) && current.samples >= minSamples;
    const absoluteChange = usable ? currentValue - baselineValue : null;
    const percentageChange = usable && baselineValue !== 0 ? (absoluteChange / Math.abs(baselineValue)) * 100 : null;
    const worse = percentageChange === null ? false : metric.direction === "lower_is_worse" ? percentageChange < -5 : percentageChange > 5;
    return {
      key: metric.key,
      label: metric.label,
      unit: metric.unit,
      informational: Boolean(metric.informational),
      baseline: baselineValue ?? null,
      current: currentValue ?? null,
      absoluteChange,
      percentageChange,
      sampleSize: current.samples,
      minSamples,
      state: !usable ? "insufficient_samples" : metric.informational ? "informational" : worse ? "worse" : "stable",
    };
  });

  return {
    component,
    componentLabel: RELEASE_COMPONENT_LABEL[component] ?? component,
    baseline,
    current,
    rows,
    options: releases.map((release) => ({ value: release.id, label: `${release.version} · build ${release.build}` })),
    note: "Rates and percentiles are normalised over requests, sessions and executions. Sample size is shown for every row; a verdict is withheld below the minimum.",
  };
}

export function buildReleaseDetail(snapshot, releaseId, { rangeKey = "24h" } = {}) {
  const release = (snapshot.releases ?? []).find((entry) => entry.id === releaseId) ?? null;
  if (!release) return null;

  const regressions = (snapshot.regressions ?? []).filter((regression) => regression.releaseId === release.id);
  const crashGroups = release.component === RELEASE_COMPONENT.MOBILE
    ? groupCrashes((snapshot.crashReports ?? []).filter((report) => report.appVersion === release.version)).slice(0, 6)
    : [];
  const traces = (snapshot.traces ?? []).filter((trace) => trace.appVersion === release.version).slice(0, 5);
  const relatedEvents = (snapshot.events ?? []).filter((event) => event.component === release.component).slice(0, 6);
  const siblings = (snapshot.releases ?? []).filter((entry) => entry.component === release.component && entry.id !== release.id);

  return {
    release: { ...release, componentLabel: RELEASE_COMPONENT_LABEL[release.component] ?? release.component },
    regressions,
    crashGroups,
    traces,
    relatedEvents,
    comparison: { component: release.component, siblings: siblings.map((entry) => ({ value: entry.id, label: entry.version })) },
    rangeKey,
  };
}

/** Regression list with the full detection record for every verdict. */
export function buildRegressions(snapshot, { state = null, component = null } = {}) {
  const rows = (snapshot.regressions ?? []).filter((regression) => (!state || regression.state === state) && (!component || regression.component === component));
  return {
    generatedAt: snapshot.clock,
    rows,
    detected: rows.filter((row) => row.state === REGRESSION_STATE.DETECTED),
    insufficient: rows.filter((row) => row.state === REGRESSION_STATE.INSUFFICIENT),
    byMetric: countBy(rows, (row) => row.metric),
    note: "Detection compares an observed value with a baseline over an explicit evaluation window. It is a threshold shift with a minimum sample size, not a statistical significance test.",
  };
}

export { COMPARISON_METRICS, REGRESSION_METRIC };