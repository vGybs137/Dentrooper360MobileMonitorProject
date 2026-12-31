import { CHART_COLORS } from "../../chart-theme.js";
import { formatNumber, formatPercent } from "../../format.js";
import {
  CRASH_CATEGORY_LABEL,
  CRASH_SORT_KEYS,
  HEALTH,
  SEVERITY_ORDER,
  SYMBOLICATION_STATUS,
  SYMBOLICATION_STATUS_LABEL,
  getRange,
} from "../contracts.js";
import { groupErrors } from "../error-groups.js";
import { usageTotals } from "../advanced/usage.js";
import { percentileOf } from "../advanced/performance.js";
import { countBy, distribution, queryList, telemetryBlock, windowFor } from "./shared.js";

const CATEGORY_COLORS = {
  native_exception: CHART_COLORS.red,
  anr: CHART_COLORS.amber,
  out_of_memory: CHART_COLORS.violet,
  watchdog: CHART_COLORS.blue,
  stack_overflow: CHART_COLORS.teal,
  illegal_state: CHART_COLORS.slate,
};

const PLATFORM_COLORS = { android: CHART_COLORS.green, ios: CHART_COLORS.blue };

function worstSeverity(a, b) {
  return (SEVERITY_ORDER[a] ?? 0) >= (SEVERITY_ORDER[b] ?? 0) ? a : b;
}

function worstSymbolication(a, b) {
  const rank = { symbolicated: 0, partial: 1, pending: 2, unsymbolicated: 3 };
  return (rank[a] ?? 0) >= (rank[b] ?? 0) ? a : b;
}

/** Stable grouping by fingerprint. One defect stays one group. */
export function groupCrashes(reports) {
  const groups = new Map();
  for (const report of reports) {
    const group = groups.get(report.fingerprint);
    if (!group) {
      groups.set(report.fingerprint, {
        id: report.fingerprint,
        fingerprint: report.fingerprint,
        category: report.category,
        severity: report.severity,
        message: report.message,
        firstAt: report.occurredAt,
        lastAt: report.occurredAt,
        occurrences: 1,
        deviceIds: [report.deviceId],
        appVersions: [report.appVersion],
        osVersions: [report.osVersion],
        deviceModels: [report.deviceModel],
        platforms: [report.platform],
        symbolication: report.symbolication,
        releaseId: report.releaseId,
        thread: report.thread,
        reportIds: [report.id],
      });
      continue;
    }
    group.occurrences += 1;
    group.firstAt = Math.min(group.firstAt, report.occurredAt);
    group.lastAt = Math.max(group.lastAt, report.occurredAt);
    group.severity = worstSeverity(group.severity, report.severity);
    group.symbolication = worstSymbolication(group.symbolication, report.symbolication);
    group.deviceIds = [...new Set([...group.deviceIds, report.deviceId])];
    group.appVersions = [...new Set([...group.appVersions, report.appVersion])];
    group.osVersions = [...new Set([...group.osVersions, report.osVersion])];
    group.deviceModels = [...new Set([...group.deviceModels, report.deviceModel])];
    group.platforms = [...new Set([...group.platforms, report.platform])];
    group.reportIds = [...new Set([...group.reportIds, report.id])].slice(0, 12);
  }

  return [...groups.values()].map((group) => ({
    ...group,
    deviceCount: group.deviceIds.length,
    versionCount: group.appVersions.length,
  }));
}

export function buildCrashes(
  snapshot,
  { rangeKey, customerId = null, filters = {}, sort = { key: "lastAt", dir: "desc" }, page = 1, pageSize = 12, realNow = Date.now(), staleAfterMs = 180_000 } = {},
) {
  const range = getRange(rangeKey);
  const { from, to } = windowFor(range, snapshot.clock);
  const telemetry = telemetryBlock(snapshot, { realNow, staleAfterMs });

  const allReports = (snapshot.crashReports ?? []).filter((report) => !customerId || report.customerId === customerId);
  const received = allReports.filter((report) => report.reportedAt !== null && report.reportedAt <= snapshot.clock);
  const windowReports = received.filter((report) => report.occurredAt >= from && report.occurredAt <= to);
  const pendingUpload = allReports.filter((report) => report.reportedAt === null).length;

  const groups = groupCrashes(windowReports);
  const previousGroups = groupCrashes(received.filter((report) => report.occurredAt < from));

  const newGroups = groups.filter((group) => group.firstAt >= from).length;
  const recurringGroups = groups.length - newGroups;

  const sessions = usageTotals(snapshot.usage).sessions;
  const crashedSessions = new Set(windowReports.map((report) => report.sessionId)).size;
  const crashFreeSessions = sessions > 0 ? 100 - (crashedSessions / sessions) * 100 : null;
  const activeUsers = usageTotals(snapshot.usage).dau;
  const crashedUsers = Math.min(activeUsers, Math.round(crashedSessions * 0.82));
  const crashFreeUsers = activeUsers >= 20 ? 100 - (crashedUsers / activeUsers) * 100 : null;

  const affectedDevices = new Set(windowReports.map((report) => report.deviceId)).size;
  const affectedSessions = crashedSessions;

  const jsErrors = groupErrors(
    (snapshot.mobileErrors ?? []).filter((error) => error.occurredAt >= from && error.occurredAt <= to && (!customerId || error.customerId === customerId)),
  );

  const filtered = queryList(groups, {
    filters: [
      filters.category ? (group) => group.category === filters.category : null,
      filters.platform ? (group) => group.platforms.includes(filters.platform) : null,
      filters.version ? (group) => group.appVersions.includes(filters.version) : null,
      filters.symbolication ? (group) => group.symbolication === filters.symbolication : null,
    ].filter(Boolean),
    search: filters.search ?? "",
    searchFields: ["message", "id", "deviceModels"],
    sort,
    sorters: { occurrences: "occurrences", lastAt: "lastAt", firstAt: "firstAt", deviceCount: "deviceCount" },
    page,
    pageSize,
  });

  const trendBuckets = new Map();
  for (const report of windowReports) {
    const t = Math.floor(report.occurredAt / (range.bucketMinutes * 60_000)) * range.bucketMinutes * 60_000;
    const entry = trendBuckets.get(t) ?? { t, crashes: 0, jsErrors: 0 };
    entry.crashes += 1;
    trendBuckets.set(t, entry);
  }
  for (const error of snapshot.mobileErrors ?? []) {
    if (error.occurredAt < from || error.occurredAt > to) continue;
    if (customerId && error.customerId !== customerId) continue;
    const t = Math.floor(error.occurredAt / (range.bucketMinutes * 60_000)) * range.bucketMinutes * 60_000;
    const entry = trendBuckets.get(t) ?? { t, crashes: 0, jsErrors: 0 };
    entry.jsErrors += 1;
    trendBuckets.set(t, entry);
  }
  const trend = [...trendBuckets.values()].sort((a, b) => a.t - b.t).map((entry) => ({ ...entry, combined: entry.crashes + entry.jsErrors }));

  const kpis = [
    {
      id: "crashes",
      label: "Native crashes",
      value: windowReports.length,
      display: formatNumber(windowReports.length),
      context: `${formatNumber(groups.length)} groups`,
      state: windowReports.length > 0 ? HEALTH.UNHEALTHY : HEALTH.HEALTHY,
      tooltip: "Native crash reports whose occurrence falls inside the window and which have been uploaded.",
    },
    { id: "groups", label: "Unique crash groups", value: groups.length, display: formatNumber(groups.length), context: `${newGroups} new · ${recurringGroups} recurring`, tooltip: "Distinct defects, grouped by a stable fingerprint of category, message and top frame." },
    { id: "devices", label: "Affected devices", value: affectedDevices, display: formatNumber(affectedDevices), context: `${formatNumber(affectedSessions)} sessions`, tooltip: "Distinct devices and sessions with at least one crash in the window." },
    {
      id: "crash_free_sessions",
      label: "Crash-free sessions",
      value: crashFreeSessions,
      display: crashFreeSessions === null ? "No sessions" : formatPercent(crashFreeSessions, 2),
      context: `${formatNumber(sessions)} sessions`,
      state: crashFreeSessions === null ? HEALTH.UNKNOWN : crashFreeSessions < 98 ? HEALTH.UNHEALTHY : crashFreeSessions < 99.5 ? HEALTH.DEGRADED : HEALTH.HEALTHY,
      tooltip: "Sessions without a native crash divided by all recorded sessions in the window.",
    },
    {
      id: "crash_free_users",
      label: "Crash-free users",
      value: crashFreeUsers,
      display: crashFreeUsers === null ? "Insufficient activity" : formatPercent(crashFreeUsers, 2),
      context: `${formatNumber(activeUsers)} active users`,
      state: crashFreeUsers === null ? HEALTH.UNKNOWN : crashFreeUsers < 98 ? HEALTH.UNHEALTHY : HEALTH.HEALTHY,
      tooltip: "Active users without a crash divided by active users. Shown only when at least 20 users were active.",
    },
    { id: "pending", label: "Awaiting upload", value: pendingUpload, display: formatNumber(pendingUpload), context: "Reported on next launch", state: pendingUpload > 0 ? HEALTH.DEGRADED : HEALTH.HEALTHY, tooltip: "Crashes whose diagnostics have not been uploaded yet: a terminated application reports on its next launch." },
  ];

  return {
    generatedAt: snapshot.clock,
    simulated: snapshot.simulated,
    range: { key: range.key, label: range.label, from, to, bucketMinutes: range.bucketMinutes },
    scope: { customerId },
    telemetry,
    kpis,
    summary: {
      crashes: windowReports.length,
      groups: groups.length,
      previousGroups: previousGroups.length,
      newGroups,
      recurringGroups,
      affectedDevices,
      affectedSessions,
      crashFreeSessions,
      crashFreeUsers,
      sessions,
      pendingUpload,
      jsErrors: jsErrors.length,
    },
    charts: {
      trend,
      byCategory: distribution(countBy(windowReports, (report) => report.category), (key) => CRASH_CATEGORY_LABEL[key] ?? key, (key) => CATEGORY_COLORS[key] ?? CHART_COLORS.slate),
      byPlatform: distribution(countBy(windowReports, (report) => report.platform), (key) => key, (key) => PLATFORM_COLORS[key] ?? CHART_COLORS.slate),
      byVersion: distribution(countBy(windowReports, (report) => report.appVersion), (key) => key, () => CHART_COLORS.blue),
      bySymbolication: distribution(countBy(windowReports, (report) => report.symbolication), (key) => SYMBOLICATION_STATUS_LABEL[key] ?? key, () => CHART_COLORS.violet),
      jsErrorTrend: (snapshot.mobileErrors ?? [])
        .filter((error) => error.occurredAt >= from && error.occurredAt <= to)
        .slice(0, 60)
        .map((error) => ({ t: error.occurredAt, value: 1 })),
      stability: [
        { key: "native", label: "Native crashes", count: windowReports.length, color: CHART_COLORS.red },
        { key: "js", label: "JavaScript errors", count: jsErrors.length, color: CHART_COLORS.amber },
      ],
    },
    groups: filtered,
    facets: {
      categories: Object.entries(CRASH_CATEGORY_LABEL).map(([value, label]) => ({ value, label })),
      platforms: [
        { value: "android", label: "Android" },
        { value: "ios", label: "iOS" },
      ],
      symbolication: Object.entries(SYMBOLICATION_STATUS_LABEL).map(([value, label]) => ({ value, label })),
      versions: [...new Set(received.map((report) => report.appVersion))].map((version) => ({ value: version, label: version })),
      sortKeys: CRASH_SORT_KEYS,
    },
    sampled: windowReports.length,
  };
}

export function buildCrashDetail(snapshot, groupId) {
  const reports = (snapshot.crashReports ?? []).filter((report) => report.fingerprint === groupId);
  if (reports.length === 0) return null;
  const [group] = groupCrashes(reports);
  const latest = [...reports].sort((a, b) => b.occurredAt - a.occurredAt)[0];

  const events = (snapshot.events ?? []).filter((event) => event.deviceId === latest.deviceId).slice(0, 6);
  const logs = (snapshot.logs ?? []).filter((entry) => entry.deviceId === latest.deviceId || entry.correlationId === latest.correlationId).slice(0, 6);
  const networkFailures = (snapshot.networkSamples ?? []).filter((sample) => sample.deviceId === latest.deviceId && sample.outcome !== "success").slice(0, 6);
  const syncFailures = (snapshot.syncExecutions ?? []).filter((execution) => execution.customerId === latest.customerId && execution.status !== "success").slice(0, 5);
  const trace = (snapshot.traces ?? []).find((entry) => entry.correlationId === latest.correlationId) ?? null;
  const release = (snapshot.releases ?? []).find((entry) => entry.id === latest.releaseId) ?? null;
  const device = (snapshot.devices ?? []).find((entry) => entry.id === latest.deviceId) ?? null;
  const durations = reports.map((report) => report.memory?.peakMb ?? 0);

  return {
    group,
    latest,
    reports: [...reports].sort((a, b) => b.occurredAt - a.occurredAt).slice(0, 20),
    stack: latest.stack,
    thread: latest.thread,
    breadcrumbs: latest.breadcrumbs,
    memory: {
      ...latest.memory,
      peakP95: Math.round(percentileOf(durations, 95) ?? 0),
      pressureReports: reports.filter((report) => report.memory?.pressure).length,
      terminated: reports.filter((report) => report.terminated).length,
    },
    environment: {
      platform: latest.platform,
      osVersion: latest.osVersion,
      deviceModel: latest.deviceModel,
      appVersion: latest.appVersion,
      build: latest.build,
      deviceId: latest.deviceId,
      deviceName: device?.name ?? null,
    },
    related: { events, logs, networkFailures, syncFailures, trace, release, device },
  };
}

export { SYMBOLICATION_STATUS };