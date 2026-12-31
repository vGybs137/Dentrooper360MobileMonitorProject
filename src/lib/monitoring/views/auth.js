import { CHART_COLORS } from "../../chart-theme.js";
import { formatNumber, formatPercent } from "../../format.js";
import {
  AUTH_CATEGORY_LABEL,
  AUTH_RISK,
  AUTH_RISK_ORDER,
  HEALTH,
  SEVERITY_ORDER,
  authEventLabel,
  getRange,
} from "../contracts.js";
import { escalateSeverity, failureReasonLabel, securityWeight, worstRisk } from "../auth-events.js";
import { countBy, distribution, queryList, telemetryBlock, windowFor } from "./shared.js";

const CATEGORY_COLORS = {
  session: CHART_COLORS.blue,
  token: CHART_COLORS.amber,
  pairing: CHART_COLORS.cyan,
  clinic_switch: CHART_COLORS.teal,
  account: CHART_COLORS.red,
  authorization: CHART_COLORS.violet,
  verification: CHART_COLORS.green,
  recovery: CHART_COLORS.slate,
  role: CHART_COLORS.violet,
  permission: CHART_COLORS.violet,
  unknown: CHART_COLORS.slate,
};

const RISK_COLORS = {
  [AUTH_RISK.NONE]: CHART_COLORS.slate,
  [AUTH_RISK.LOW]: CHART_COLORS.blue,
  [AUTH_RISK.MEDIUM]: CHART_COLORS.amber,
  [AUTH_RISK.HIGH]: CHART_COLORS.red,
};

function bucketize(records, from, to, bucketMinutes, accessor) {
  const step = bucketMinutes * 60_000;
  const start = Math.floor(from / step) * step;
  const points = [];
  for (let t = start; t <= to; t += step) points.push({ t, success: 0, failure: 0, other: 0 });
  for (const record of records) {
    const index = Math.floor((accessor(record) - start) / step);
    const point = points[index];
    if (!point) continue;
    if (record.succeeded) point.success += 1;
    else point.failure += 1;
  }
  return points;
}

/**
 * Authentication & security view model.
 *
 * Every number here is derived from the audit buffer in the selected range, so
 * the KPIs, the charts and the audit explorer can never disagree.
 */
export function buildAuthSecurity(snapshot, options = {}) {
  const {
    rangeKey = "24h",
    customerId = null,
    filters = {},
    sort = { key: "occurredAt", dir: "desc" },
    page = 1,
    pageSize = 25,
    staleAfterMs = 180_000,
    realNow = Date.now(),
  } = options;

  const range = getRange(rangeKey);
  const now = snapshot.clock;
  const { from, to, bucketMinutes } = windowFor(range, now);

  const scoped = snapshot.authEvents.filter((record) => record.occurredAt >= from && record.occurredAt <= to && (!customerId || record.customerId === customerId));

  const clinics = snapshot.customers
    .filter((customer) => !customerId || customer.id === customerId)
    .map((customer) => {
      const records = scoped.filter((record) => record.customerId === customer.id);
      const failures = records.filter((record) => !record.succeeded);
      const reuse = records.filter((record) => record.eventType === "RefreshReuseDetected" || record.eventType === "RegistrationRecoveryReuseDetected");
      const lockouts = records.filter((record) => record.eventType === "AccountLocked");
      const denied = records.filter((record) => record.eventType === "MobileSyncDenied" || record.eventType === "CoreSyncDenied");
      const loginRecords = records.filter((record) => record.eventType === "LoginSucceeded" || record.eventType === "LoginFailed");
      const loginFailures = loginRecords.filter((record) => record.eventType === "LoginFailed").length;
      const failureRate = loginRecords.length > 0 ? (loginFailures / loginRecords.length) * 100 : 0;
      const risk = worstRisk(records.map((record) => record.derived.risk));
      const elevated = failureRate > 15 || reuse.length > 0;
      return {
        id: customer.id,
        name: customer.name,
        events: records.length,
        failures: failures.length,
        failureRate,
        reuse: reuse.length,
        lockouts: lockouts.length,
        denied: denied.length,
        risk,
        elevated,
        riskScore: records.reduce((sum, record) => sum + securityWeight(record), 0),
        href: `/clinics/${customer.id}`,
      };
    })
    .sort((a, b) => b.riskScore - a.riskScore);

  const elevatedClinics = clinics.filter((clinic) => clinic.elevated);
  const elevatedIds = new Set(elevatedClinics.map((clinic) => clinic.id));

  // Failures inside an elevated clinic are shown one severity step higher.
  const decorated = scoped.map((record) => {
    const escalated = !record.succeeded && elevatedIds.has(record.customerId);
    return {
      ...record,
      elevated: escalated,
      displaySeverity: escalated ? escalateSeverity(record.derived.severity, 1) : record.derived.severity,
    };
  });

  const devices = customerId ? snapshot.devices.filter((device) => device.customerId === customerId) : snapshot.devices;
  const validSessions = devices.filter((device) => device.sessionValid).length;
  const lockedDevices = devices.filter((device) => device.locked).length;
  const loginRecords = scoped.filter((record) => record.eventType === "LoginSucceeded" || record.eventType === "LoginFailed");
  const loginSuccess = loginRecords.filter((record) => record.eventType === "LoginSucceeded").length;
  const loginFailure = loginRecords.length - loginSuccess;
  const loginFailureRate = loginRecords.length > 0 ? (loginFailure / loginRecords.length) * 100 : 0;
  const tokenReuse = scoped.filter((record) => record.eventType === "RefreshReuseDetected" || record.eventType === "RegistrationRecoveryReuseDetected").length;
  const lockouts = scoped.filter((record) => record.eventType === "AccountLocked").length;
  const unauthorized = scoped.filter((record) => record.eventType === "MobileSyncDenied" || record.eventType === "CoreSyncDenied").length;
  const refreshFailures = scoped.filter((record) => record.eventType === "RefreshFailed").length;
  const securityAlerts = scoped.filter((record) => record.derived.risk === AUTH_RISK.HIGH || record.derived.risk === AUTH_RISK.MEDIUM).length;

  const kpis = [
    {
      id: "login_success",
      label: "Successful logins",
      value: loginSuccess,
      display: formatNumber(loginSuccess),
      context: `${formatNumber(loginRecords.length)} login attempts`,
      tooltip: "LoginSucceeded audit records in the selected range and clinic scope.",
    },
    {
      id: "login_failure",
      label: "Failed logins",
      value: loginFailure,
      display: formatNumber(loginFailure),
      state: loginFailureRate > 15 ? HEALTH.DEGRADED : undefined,
      context: `${formatPercent(loginFailureRate, 1)} of attempts`,
      tooltip: "LoginFailed audit records in the selected range. Routine failures are informational, not incidents.",
    },
    {
      id: "valid_sessions",
      label: "Valid provider sessions",
      value: validSessions,
      display: formatNumber(validSessions),
      context: `${formatPercent(devices.length ? (validSessions / devices.length) * 100 : 0, 1)} of registered devices`,
      tooltip: "Devices holding a provider session that has not expired or been revoked. This is not the same as users actively working.",
    },
    {
      id: "registered_devices",
      label: "Registered devices",
      value: devices.length,
      display: formatNumber(devices.length),
      context: `${formatNumber(lockedDevices)} locked`,
      tooltip: "Mobile installations registered to a clinic in the current scope.",
    },
    {
      id: "token_reuse",
      label: "Token reuse detected",
      value: tokenReuse,
      display: formatNumber(tokenReuse),
      state: tokenReuse > 0 ? HEALTH.UNHEALTHY : HEALTH.HEALTHY,
      context: "critical by definition",
      tooltip: "RefreshReuseDetected and RegistrationRecoveryReuseDetected records. These indicate credential theft and are always critical.",
    },
    {
      id: "lockouts",
      label: "Account lockouts",
      value: lockouts,
      display: formatNumber(lockouts),
      state: lockouts > 0 ? HEALTH.DEGRADED : HEALTH.HEALTHY,
      context: `${formatNumber(refreshFailures)} refresh failures`,
      tooltip: "AccountLocked audit records. A lockout can be a user mistake or an attack; severity depends on the surrounding failures.",
    },
    {
      id: "unauthorized",
      label: "Unauthorized attempts",
      value: unauthorized,
      display: formatNumber(unauthorized),
      state: unauthorized > 0 ? HEALTH.DEGRADED : HEALTH.HEALTHY,
      context: "synchronization scope denials",
      tooltip: "MobileSyncDenied and CoreSyncDenied records: a device or service tried to synchronize outside its permitted scope.",
    },
    {
      id: "security_alerts",
      label: "Security-relevant events",
      value: securityAlerts,
      display: formatNumber(securityAlerts),
      context: `${formatNumber(scoped.length)} audit records`,
      tooltip: "Audit records classified medium or high risk by the event registry.",
    },
    {
      id: "elevated_clinics",
      label: "Clinics with elevated activity",
      value: elevatedClinics.length,
      display: formatNumber(elevatedClinics.length),
      state: elevatedClinics.length > 0 ? HEALTH.DEGRADED : HEALTH.HEALTHY,
      context: elevatedClinics.length > 0 ? elevatedClinics.map((clinic) => clinic.name).slice(0, 2).join(", ") : "none",
      tooltip: "Clinics whose login failure rate exceeds 15% or where token reuse was detected in range.",
    },
  ];

  const activity = bucketize(scoped, from, to, bucketMinutes, (record) => record.occurredAt);
  const failureReasons = distribution(
    countBy(scoped.filter((record) => !record.succeeded), (record) => record.failureReason ?? "unspecified"),
    (key) => failureReasonLabel(key),
    () => CHART_COLORS.amber,
  );
  const categoryDistribution = distribution(
    countBy(scoped, (record) => record.derived.category),
    (key) => AUTH_CATEGORY_LABEL[key] ?? key,
    (key) => CATEGORY_COLORS[key] ?? CHART_COLORS.slate,
  );
  const clinicActivity = clinics
    .filter((clinic) => clinic.events > 0)
    .slice(0, 8)
    .map((clinic) => ({ key: clinic.id, label: clinic.name, count: clinic.events, color: RISK_COLORS[clinic.risk] ?? CHART_COLORS.slate }));

  const listFilters = [
    (record) => (!filters.customerId || record.customerId === filters.customerId),
    (record) => (!filters.eventType || record.eventType === filters.eventType),
    (record) => (!filters.category || record.derived.category === filters.category),
    (record) => (!filters.outcome || (filters.outcome === "success" ? record.succeeded : !record.succeeded)),
    (record) => (!filters.providerId || record.providerId === filters.providerId),
    (record) => (!filters.accountId || record.accountId === filters.accountId),
    (record) => (!filters.deviceId || record.deviceId === filters.deviceId),
    (record) => (!filters.sessionId || record.sessionId === filters.sessionId),
    (record) => (!filters.risk || record.derived.risk === filters.risk),
  ];

  const records = queryList(decorated, {
    filters: listFilters,
    search: filters.search ?? "",
    searchFields: ["id", "eventType", "accountId", "providerId", "deviceId", "sessionId", "failureReason", "ipAddress"],
    sort,
    sorters: {
      occurredAt: "occurredAt",
      eventType: (record) => authEventLabel(record.eventType),
      severity: (record) => SEVERITY_ORDER[record.displaySeverity] ?? 0,
      customerId: (record) => snapshot.customers.find((customer) => customer.id === record.customerId)?.name ?? "",
      risk: (record) => AUTH_RISK_ORDER[record.derived.risk] ?? 0,
    },
    page,
    pageSize,
  });

  const facets = {
    eventTypes: countBy(scoped, "eventType").map((entry) => ({ value: entry.key, label: authEventLabel(entry.key), count: entry.count })),
    categories: countBy(scoped, (record) => record.derived.category).map((entry) => ({ value: entry.key, label: AUTH_CATEGORY_LABEL[entry.key] ?? entry.key, count: entry.count })),
    providers: countBy(scoped.filter((record) => record.providerId), "providerId").map((entry) => entry.key).slice(0, 40),
    accounts: countBy(scoped.filter((record) => record.accountId), "accountId").map((entry) => entry.key).slice(0, 40),
    devices: countBy(scoped.filter((record) => record.deviceId), "deviceId").map((entry) => entry.key).slice(0, 40),
    sessions: countBy(scoped.filter((record) => record.sessionId), "sessionId").map((entry) => entry.key).slice(0, 40),
  };

  return {
    generatedAt: now,
    simulated: snapshot.simulated,
    range: { key: range.key, label: range.label, from, to, bucketMinutes },
    scope: { customerId, customerName: customerId ? snapshot.customers.find((customer) => customer.id === customerId)?.name ?? null : null },
    telemetry: telemetryBlock(snapshot, { realNow, staleAfterMs }),
    coverage: {
      records: snapshot.authEvents.length,
      earliest: snapshot.authEvents.length > 0 ? snapshot.authEvents[snapshot.authEvents.length - 1].occurredAt : null,
      note: "Audit buffer holds the most recent records produced by the simulated backend.",
    },
    kpis,
    summary: { loginSuccess, loginFailure, loginFailureRate, tokenReuse, lockouts, unauthorized, securityAlerts, total: scoped.length },
    charts: { activity, failureReasons, categories: categoryDistribution, clinicActivity },
    clinics,
    records,
    facets,
    clinicsForFilter: snapshot.customers.map((customer) => ({ id: customer.id, name: customer.name })),
  };
}

/** Related audit records sharing a device, account or session with the selected one. */
export function relatedAuthRecords(snapshot, record, limit = 8) {
  if (!record) return [];
  return snapshot.authEvents
    .filter(
      (item) =>
        item.id !== record.id &&
        ((record.sessionId && item.sessionId === record.sessionId) ||
          (record.deviceId && item.deviceId === record.deviceId) ||
          (record.accountId && item.accountId === record.accountId)),
    )
    .slice(0, limit);
}