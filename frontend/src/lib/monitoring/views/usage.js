import { CHART_COLORS } from "../../chart-theme.js";
import { formatNumber, formatPercent } from "../../format.js";
import { HEALTH, RELEASE_COMPONENT, RELEASE_STATUS, USAGE_DEFINITIONS, USAGE_MODULE, USAGE_MODULE_LABEL } from "../contracts.js";
import { usageTotals } from "../advanced/usage.js";
import { telemetryBlock } from "./shared.js";

const MODULE_COLORS = {
  calendar: CHART_COLORS.blue,
  patients: CHART_COLORS.teal,
  recalls: CHART_COLORS.cyan,
  payments: CHART_COLORS.amber,
  authentication: CHART_COLORS.violet,
  settings: CHART_COLORS.slate,
  synchronization: CHART_COLORS.green,
  startup: CHART_COLORS.red,
};

/**
 * Usage analytics view. Aggregates only: pseudonymous counts, never a person,
 * never content. Definitions are shipped with the figures so a number cannot be
 * read as something else.
 */
export function buildUsage(snapshot, { rangeKey = "7d", filters = {}, realNow = Date.now(), staleAfterMs = 180_000 } = {}) {
  const telemetry = telemetryBlock(snapshot, { realNow, staleAfterMs });
  const usage = snapshot.usage ?? { days: [] };
  const days = usage.days ?? [];
  const totals = usageTotals(usage);

  const moduleTotals = {};
  const screenTotals = {};
  for (const day of days) {
    for (const [key, value] of Object.entries(day.modules ?? {})) moduleTotals[key] = (moduleTotals[key] ?? 0) + value;
    for (const [key, value] of Object.entries(day.screens ?? {})) screenTotals[key] = (screenTotals[key] ?? 0) + value;
  }

  const modules = Object.entries(moduleTotals)
    .map(([key, sessions]) => ({
      key,
      label: USAGE_MODULE_LABEL[key] ?? key,
      sessions,
      share: totals.sessions > 0 ? (sessions / totals.sessions) * 100 : null,
      color: MODULE_COLORS[key] ?? CHART_COLORS.slate,
    }))
    .sort((a, b) => b.sessions - a.sessions)
    .filter((row) => !filters.module || row.key === filters.module);

  const screens = Object.entries(screenTotals)
    .map(([key, visits]) => ({
      key,
      label: key,
      visits,
      module: key.split(".")[1] ?? null,
      share: totals.sessions > 0 ? (visits / totals.sessions) * 100 : null,
    }))
    .sort((a, b) => b.visits - a.visits);

  const platformRows = [
    { key: "android", label: "Android", devices: days.at(-1)?.byPlatform.android ?? 0 },
    { key: "ios", label: "iOS", devices: days.at(-1)?.byPlatform.ios ?? 0 },
  ];
  const platformTotal = platformRows.reduce((sum, row) => sum + row.devices, 0);
  const platforms = platformRows.map((row) => ({ ...row, share: platformTotal > 0 ? (row.devices / platformTotal) * 100 : null }));

  const mobileReleases = (snapshot.releases ?? []).filter((release) => release.component === RELEASE_COMPONENT.MOBILE);
  const versions = mobileReleases.map((release) => ({
    version: release.version,
    devices: release.reportingCount,
    adoption: release.adoptionPct,
    status: release.status === RELEASE_STATUS.CURRENT ? "Current" : release.status === RELEASE_STATUS.PREVIOUS ? "Previous" : "Retired",
  }));

  const clinicCounts = new Map();
  for (const device of snapshot.devices ?? []) {
    for (const clinicId of device.clinicIds ?? [device.customerId]) {
      if (!clinicId) continue;
      clinicCounts.set(clinicId, (clinicCounts.get(clinicId) ?? 0) + 1);
    }
  }
  const totalClinicDevices = [...clinicCounts.values()].reduce((sum, value) => sum + value, 0);
  const clinics = [...clinicCounts.entries()]
    .map(([customerId, devices]) => ({
      customerId,
      name: (snapshot.customers ?? []).find((customer) => customer.id === customerId)?.name ?? customerId,
      devices,
      share: totalClinicDevices > 0 ? (devices / totalClinicDevices) * 100 : null,
    }))
    .sort((a, b) => b.devices - a.devices);

  const kpis = [
    { id: "dau", label: "Daily active users", value: totals.dau, display: formatNumber(totals.dau), context: `${formatNumber(totals.activeDevices)} devices today`, tooltip: USAGE_DEFINITIONS.activeUser },
    { id: "wau", label: "Weekly active users", value: totals.wau, display: formatNumber(totals.wau), context: "Last 7 days", tooltip: USAGE_DEFINITIONS.activeUser },
    { id: "mau", label: "Monthly active users", value: totals.mau, display: formatNumber(totals.mau), context: "Rolling window", tooltip: USAGE_DEFINITIONS.activeUser },
    { id: "sessions", label: "Sessions", value: totals.sessions, display: formatNumber(totals.sessions), context: `${formatNumber(totals.launches)} launches`, tooltip: USAGE_DEFINITIONS.session },
    { id: "duration", label: "Average session", value: totals.averageSessionMs, display: `${Math.round(totals.averageSessionMs / 60_000)} min`, context: "Per session", tooltip: USAGE_DEFINITIONS.session },
    {
      id: "offline",
      label: "Offline sessions",
      value: totals.offlineSessions,
      display: formatNumber(totals.offlineSessions),
      context: totals.sessions > 0 ? `${formatPercent((totals.offlineSessions / totals.sessions) * 100, 1)} of sessions` : "No sessions",
      state: HEALTH.HEALTHY,
      tooltip: USAGE_DEFINITIONS.offlineUsage,
    },
  ];

  return {
    generatedAt: snapshot.clock,
    simulated: snapshot.simulated,
    range: { key: `${days.length || 0}d`, label: days.length > 0 ? `Last ${days.length} days` : "No usage window", from: days[0]?.t ?? null, to: days.at(-1)?.t ?? null, bucketMinutes: 1440 },
    telemetry,
    kpis,
    summary: totals,
    charts: {
      daily: days.map((day) => ({ t: day.t, activeUsers: day.activeUsers, activeDevices: day.activeDevices, sessions: day.sessions, offline: day.offlineSessions })),
      platformMix: platforms.map((row) => ({ key: row.key, label: row.label, count: row.devices, color: row.key === "android" ? CHART_COLORS.green : CHART_COLORS.blue })),
      moduleMix: modules.slice(0, 8).map((row) => ({ key: row.key, label: row.label, count: row.sessions, color: row.color })),
      versionMix: versions.map((row) => ({ key: row.version, label: row.version, count: row.devices, color: CHART_COLORS.blue })),
    },
    modules,
    screens: filters.screen ? screens.filter((row) => row.key === filters.screen) : screens,
    platforms,
    versions,
    clinics,
    definitions: USAGE_DEFINITIONS,
    facets: {
      modules: Object.entries(USAGE_MODULE_LABEL).map(([value, label]) => ({ value, label })),
      screens: screens.map((row) => ({ value: row.key, label: row.label })),
    },
    moduleKeys: Object.values(USAGE_MODULE),
  };
}