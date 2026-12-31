import { CHART_COLORS } from "../../chart-theme.js";
import { formatNumber, formatPercent } from "../../format.js";
import {
  API_SOURCE,
  HEALTH,
  MOBILE_ERROR_CATEGORY_LABEL,
  MOBILE_PERF_METRIC,
  MOBILE_PERF_METRIC_LABEL,
  MOBILE_PERF_METRICS,
  NETWORK_OUTCOME,
  NETWORK_TYPE,
  NETWORK_TYPE_LABEL,
  getRange,
} from "../contracts.js";
import { averageSeries, seriesFor, sumSeries } from "../metrics.js";
import { ratePercent, round, summariseSamples } from "../api-metrics.js";
import { groupErrors } from "../error-groups.js";
import { deviceReporting } from "../observability.js";
import { countBy, distribution, queryList, telemetryBlock, windowFor } from "./shared.js";

const PLATFORM_COLORS = { ios: CHART_COLORS.blue, android: CHART_COLORS.green };

const CATEGORY_COLORS = {
  js_runtime: CHART_COLORS.red,
  unhandled_rejection: CHART_COLORS.orange,
  initialization: CHART_COLORS.violet,
  navigation: CHART_COLORS.amber,
  local_database: CHART_COLORS.teal,
  network: CHART_COLORS.blue,
  sync: CHART_COLORS.cyan,
};

export function buildMobile(
  snapshot,
  {
    rangeKey,
    customerId = null,
    filters = {},
    sort = { key: "occurrences", dir: "desc" },
    page = 1,
    pageSize = 10,
    errorFilters = {},
    errorPage = 1,
    errorPageSize = 10,
    realNow = Date.now(),
    staleAfterMs = 180_000,
  } = {},
) {
  const range = getRange(rangeKey);
  const { from, to } = windowFor(range, snapshot.clock);
  const telemetry = telemetryBlock(snapshot, { realNow, staleAfterMs });

  const devices = snapshot.devices.filter((device) => !customerId || device.clinicIds?.includes(customerId) || device.customerId === customerId);
  const deviceIds = new Set(devices.map((device) => device.id));
  const errors = snapshot.mobileErrors.filter((error) => error.occurredAt >= from && error.occurredAt <= to && deviceIds.has(error.deviceId));
  const perf = snapshot.mobilePerf.filter((sample) => sample.occurredAt >= from && sample.occurredAt <= to && deviceIds.has(sample.deviceId));
  const network = snapshot.networkSamples.filter((sample) => sample.occurredAt >= from && sample.occurredAt <= to && deviceIds.has(sample.deviceId));

  const launches = Math.round(sumSeries(seriesFor("mobile.launches", { from, to, bucketMinutes: range.bucketMinutes, seed: snapshot.seed, customerId, scenarioKey: snapshot.scenarioKey })));
  const dau = Math.round(averageSeries(seriesFor("mobile.dau", { from, to, bucketMinutes: range.bucketMinutes, seed: snapshot.seed, customerId, scenarioKey: snapshot.scenarioKey })));
  const startupP50 = Math.round(averageSeries(seriesFor("mobile.startup.p50", { from, to, bucketMinutes: range.bucketMinutes, seed: snapshot.seed, customerId, scenarioKey: snapshot.scenarioKey })));
  const startupP95 = Math.round(averageSeries(seriesFor("mobile.startup.p95", { from, to, bucketMinutes: range.bucketMinutes, seed: snapshot.seed, customerId, scenarioKey: snapshot.scenarioKey })));

  const reporting = devices.filter((device) => deviceReporting(device, snapshot.clock) === "reporting").length;
  const delayedSync = devices.filter((device) => device.lastSyncAt && snapshot.clock - device.lastSyncAt > 6 * 3_600_000).length;
  const syncSuccessRate = devices.length > 0 ? round(((devices.length - delayedSync) / devices.length) * 100, 1) : null;

  const groups = groupErrors(errors);
  const filteredGroups = queryList(groups, {
    filters: [
      errorFilters.category ? (group) => group.category === errorFilters.category : null,
      errorFilters.platform ? (group) => group.platforms.includes(errorFilters.platform) : null,
      errorFilters.version ? (group) => group.appVersions.includes(errorFilters.version) : null,
    ].filter(Boolean),
    search: errorFilters.search ?? "",
    searchFields: ["message", "id", "category"],
    sort,
    page: errorPage,
    pageSize: errorPageSize,
  });

  const performance = MOBILE_PERF_METRICS.map((metric) => {
    const samples = perf.filter((sample) => sample.metric === metric);
    const summary = summariseSamples(samples.map((sample) => sample.durationMs));
    const byPlatform = ["ios", "android"].map((platform) => {
      const subset = summariseSamples(samples.filter((sample) => sample.platform === platform).map((sample) => sample.durationMs));
      return { platform, count: subset.count, p50: subset.p50, p95: subset.p95 };
    });
    return { metric, label: MOBILE_PERF_METRIC_LABEL[metric], ...summary, byPlatform, sufficient: summary.count >= 20 };
  });

  const networkCounts = countBy(network, "outcome");
  const networkTotals = {
    success: networkCounts.find((entry) => entry.key === NETWORK_OUTCOME.SUCCESS)?.count ?? 0,
    failure: networkCounts.find((entry) => entry.key === NETWORK_OUTCOME.FAILURE)?.count ?? 0,
    timeout: networkCounts.find((entry) => entry.key === NETWORK_OUTCOME.TIMEOUT)?.count ?? 0,
  };
  const networkTotal = network.length;
  const failureRate = ratePercent(networkTotals.failure, networkTotal);
  const timeoutRate = ratePercent(networkTotals.timeout, networkTotal);
  const durations = network.filter((sample) => sample.outcome === NETWORK_OUTCOME.SUCCESS).map((sample) => sample.durationMs);
  const networkLatency = summariseSamples(durations);
  const typeCounts = countBy(network, "networkType");
  const offlineDevices = devices.filter((device) => !device.network?.online).length;

  const versionCounts = countBy(devices, "appVersion").sort((a, b) => b.count - a.count);
  const platformCounts = countBy(devices, "platform");
  const osCounts = countBy(devices, "osVersion");

  const launchSeries = seriesFor("mobile.launches", { from, to, bucketMinutes: range.bucketMinutes, seed: snapshot.seed, customerId, scenarioKey: snapshot.scenarioKey });
  const errorSeries = seriesFor("mobile.errors", { from, to, bucketMinutes: range.bucketMinutes, seed: snapshot.seed, customerId, scenarioKey: snapshot.scenarioKey });
  const timeoutSeries = seriesFor("mobile.timeouts", { from, to, bucketMinutes: range.bucketMinutes, seed: snapshot.seed, customerId, scenarioKey: snapshot.scenarioKey });
  const startupSeries = seriesFor("mobile.startup.p95", { from, to, bucketMinutes: range.bucketMinutes, seed: snapshot.seed, customerId, scenarioKey: snapshot.scenarioKey });

  const kpis = [
    { id: "registered", label: "Registered devices", value: devices.length, display: formatNumber(devices.length), context: `${new Set(devices.map((device) => device.clinicIds?.length ?? 1)).size} membership profiles`, tooltip: "Devices with a pairing record in the selected scope. Not the same as active devices." },
    {
      id: "reporting",
      label: "Recently reporting",
      value: reporting,
      display: formatNumber(reporting),
      context: `${formatPercent(ratePercent(reporting, devices.length) ?? 0, 0)} of registered`,
      state: ratePercent(reporting, devices.length) !== null && ratePercent(reporting, devices.length) < 70 ? HEALTH.DEGRADED : HEALTH.HEALTHY,
      tooltip: "Devices that sent telemetry inside the reporting window.",
    },
    { id: "platforms", label: "Devices by platform", value: platformCounts.length, display: `${platformCounts.find((entry) => entry.key === "ios")?.count ?? 0} iOS`, context: `${platformCounts.find((entry) => entry.key === "android")?.count ?? 0} Android`, tooltip: "Registered devices split by operating system." },
    { id: "versions", label: "Application versions", value: versionCounts.length, display: `${versionCounts.length} versions`, context: versionCounts[0] ? `Latest ${versionCounts[0].key}` : "No data", tooltip: "Distinct application versions observed across devices." },
    { id: "launches", label: "Application launches", value: launches, display: formatNumber(launches), context: `${range.label} window`, tooltip: "Cold and warm launches reported by the application." },
    { id: "dau", label: "Daily active devices", value: dau, display: formatNumber(dau), context: "Rolling 24 hours", tooltip: "Distinct devices reporting activity in a rolling day. Only shown when activity data exists." },
    { id: "network_fail", label: "Network failure rate", value: failureRate, display: failureRate === null ? "No samples" : formatPercent(failureRate, 2), context: `${formatNumber(networkTotals.failure)} failed requests`, state: (failureRate ?? 0) > 8 ? HEALTH.DEGRADED : HEALTH.HEALTHY, tooltip: "Failed client requests divided by observed requests. Distinct from backend API failures." },
    { id: "timeouts", label: "Timeout rate", value: timeoutRate, display: timeoutRate === null ? "No samples" : formatPercent(timeoutRate, 2), context: `${formatNumber(networkTotals.timeout)} timeouts`, state: (timeoutRate ?? 0) > 5 ? HEALTH.DEGRADED : HEALTH.HEALTHY, tooltip: "Requests that exceeded the client timeout, including offline attempts." },
    { id: "startup", label: "Startup P95", value: startupP95, display: `${formatNumber(startupP95)} ms`, context: `P50 ${formatNumber(startupP50)} ms`, state: startupP95 > 4_500 ? HEALTH.DEGRADED : HEALTH.HEALTHY, tooltip: "95th percentile cold start duration from raw startup samples." },
    { id: "errors", label: "Runtime errors", value: errors.length, display: formatNumber(errors.length), context: `${groups.length} groups`, state: errors.length > 40 ? HEALTH.DEGRADED : HEALTH.HEALTHY, tooltip: "Sanitized runtime errors and unhandled rejections, grouped by fingerprint." },
    { id: "sync", label: "Mobile sync success", value: syncSuccessRate, display: syncSuccessRate === null ? "No devices" : formatPercent(syncSuccessRate, 1), context: `${delayedSync} delayed`, state: (syncSuccessRate ?? 100) < 80 ? HEALTH.DEGRADED : HEALTH.HEALTHY, tooltip: "Devices synchronized inside the freshness window divided by reporting devices." },
    { id: "offline", label: "Devices offline", value: offlineDevices, display: formatNumber(offlineDevices), context: "Offline is supported", tooltip: "Devices currently offline. Offline operation is a supported feature, not a fault." },
  ];

  return {
    generatedAt: snapshot.clock,
    simulated: snapshot.simulated,
    range: { key: range.key, label: range.label, from, to, bucketMinutes: range.bucketMinutes },
    scope: { customerId, customerName: customerId ? snapshot.customers.find((customer) => customer.id === customerId)?.name ?? null : null },
    telemetry,
    kpis,
    summary: { devices: devices.length, reporting, dau, launches, errors: errors.length, groups: groups.length, failureRate, timeoutRate, startupP50, startupP95, syncSuccessRate, delayedSync, offlineDevices },
    charts: {
      launches: launchSeries.map((point, index) => ({ t: point.t, launches: Math.round(point.value), errors: Math.round(errorSeries[index]?.value ?? 0) })),
      errors: errorSeries.map((point, index) => ({ t: point.t, errors: Math.round(point.value), timeouts: Math.round(timeoutSeries[index]?.value ?? 0) })),
      startup: startupSeries.map((point) => ({ t: point.t, p95: Math.round(point.value) })),
      platforms: distribution(platformCounts, (key) => (key === "ios" ? "iOS" : "Android"), (key) => PLATFORM_COLORS[key] ?? CHART_COLORS.slate),
      versions: distribution(versionCounts, (key) => key, () => CHART_COLORS.blue),
      categories: distribution(
        countBy(errors, "category"),
        (key) => MOBILE_ERROR_CATEGORY_LABEL[key] ?? key,
        (key) => CATEGORY_COLORS[key] ?? CHART_COLORS.slate,
      ),
      os: distribution(osCounts, (key) => key, () => CHART_COLORS.teal),
    },
    errorGroups: filteredGroups,
    groups,
    performance,
    network: {
      total: networkTotal,
      success: networkTotals.success,
      failure: networkTotals.failure,
      timeout: networkTotals.timeout,
      failureRate,
      timeoutRate,
      latency: networkLatency,
      types: distribution(typeCounts, (key) => NETWORK_TYPE_LABEL[key] ?? key, (key) => (key === NETWORK_TYPE.WIFI ? CHART_COLORS.blue : key === NETWORK_TYPE.CELLULAR ? CHART_COLORS.teal : CHART_COLORS.slate)),
      offlineDevices,
      transitions: devices.reduce((sum, device) => sum + (device.network?.changes24h ?? 0), 0),
    },
    versions: versionCounts,
    facets: {
      platforms: [{ value: "ios", label: "iOS" }, { value: "android", label: "Android" }],
      versions: versionCounts.map((entry) => ({ value: entry.key, label: entry.key })),
      categories: Object.entries(MOBILE_ERROR_CATEGORY_LABEL).map(([value, label]) => ({ value, label })),
    },
  };
}

/** One error group: occurrences, affected devices and versions, samples and related events. */
export function buildErrorGroupDetail(snapshot, groupId, { rangeKey, realNow = Date.now() } = {}) {
  const range = getRange(rangeKey);
  const { from, to } = windowFor(range, snapshot.clock);
  const errors = snapshot.mobileErrors.filter((error) => error.occurredAt >= from && error.occurredAt <= to);
  const group = groupErrors(errors).find((entry) => entry.id === groupId);
  if (!group) return null;

  const devices = group.deviceIds.map((deviceId) => snapshot.devices.find((device) => device.id === deviceId)).filter(Boolean);
  const events = snapshot.events.filter((event) => event.correlationId && group.samples.some((sample) => sample.correlationId === event.correlationId)).slice(0, 10);
  const versionCounts = countBy(group.samples, "appVersion");

  return { group, devices, events, versionCounts, window: { from, to } };
}

export const MOBILE_SOURCE = API_SOURCE.MOBILE;
export const PERF_METRICS = MOBILE_PERF_METRIC;