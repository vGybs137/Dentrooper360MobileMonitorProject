import { formatNumber } from "../../format.js";
import { COMPONENT_LABEL, DEFAULT_RANGE, HEALTH, INCIDENT_STATUS, SEVERITY, SEVERITY_LABEL, getRange } from "../contracts.js";
import { ratePercent } from "../api-metrics.js";
import { queryList, telemetryBlock, windowFor } from "./shared.js";

export const INCIDENT_STATUS_LABEL = {
  [INCIDENT_STATUS.OPEN]: "Open",
  [INCIDENT_STATUS.RESOLVED]: "Resolved",
};

export const INCIDENT_DETECTION_LABEL = {
  threshold: "Threshold rule",
  scenario: "Simulated scenario",
};

function incidentEvents(snapshot, incidentId) {
  return snapshot.events
    .filter((event) => event.incidentId === incidentId)
    .sort((a, b) => a.timestamp - b.timestamp);
}

/**
 * Detected incidents: automatic threshold detection per monitored component.
 * Read-only: no assignment, acknowledgement or resolution workflow exists.
 */
export function buildIncidents(
  snapshot,
  {
    rangeKey = DEFAULT_RANGE,
    customerId = null,
    filters = {},
    sort = { key: "startedAt", dir: "desc" },
    page = 1,
    pageSize = 12,
    realNow = Date.now(),
    staleAfterMs = 180_000,
  } = {},
) {
  const range = getRange(rangeKey);
  const { from, to } = windowFor(range, snapshot.clock);
  const telemetry = telemetryBlock(snapshot, { realNow, staleAfterMs });

  const scoped = snapshot.incidents
    .filter((incident) => !customerId || !incident.customerId || incident.customerId === customerId)
    .map((incident) => ({
      ...incident,
      componentLabel: COMPONENT_LABEL[incident.component] ?? incident.component,
      statusLabel: INCIDENT_STATUS_LABEL[incident.status] ?? incident.status,
      severityLabel: SEVERITY_LABEL[incident.severity] ?? incident.severity,
      detectedByLabel: INCIDENT_DETECTION_LABEL[incident.detectedBy] ?? incident.detectedBy,
      durationMs: (incident.resolvedAt ?? snapshot.clock) - incident.startedAt,
      eventCount: incidentEvents(snapshot, incident.id).length,
    }));

  const open = scoped.filter((incident) => incident.status === INCIDENT_STATUS.OPEN);
  const resolved = scoped.filter(
    (incident) => incident.status === INCIDENT_STATUS.RESOLVED && incident.resolvedAt !== null && incident.resolvedAt >= from && incident.resolvedAt <= to,
  );
  const criticalOpen = open.filter((incident) => incident.severity === SEVERITY.CRITICAL).length;
  const meanResolutionMs = resolved.length > 0 ? resolved.reduce((sum, incident) => sum + incident.durationMs, 0) / resolved.length : null;

  const kpis = [
    {
      id: "open",
      label: "Open incidents",
      value: open.length,
      display: formatNumber(open.length),
      context: `${formatNumber(scoped.length)} total detected`,
      state: open.length === 0 ? HEALTH.HEALTHY : criticalOpen > 0 ? HEALTH.UNHEALTHY : HEALTH.DEGRADED,
      tooltip: "Incidents currently open, detected automatically from component health.",
    },
    {
      id: "critical",
      label: "Critical open",
      value: criticalOpen,
      display: formatNumber(criticalOpen),
      context: criticalOpen > 0 ? "Unreachable component" : "None",
      state: criticalOpen > 0 ? HEALTH.UNHEALTHY : HEALTH.HEALTHY,
      tooltip: "Open incidents at critical severity, raised when a component is unreachable.",
    },
    {
      id: "resolved",
      label: "Resolved in range",
      value: resolved.length,
      display: formatNumber(resolved.length),
      context: `${range.label} window`,
      tooltip: "Incidents that returned to healthy inside the selected time range.",
    },
    {
      id: "mttr",
      label: "Mean time to resolve",
      value: meanResolutionMs,
      display: meanResolutionMs === null ? "—" : formatResolution(meanResolutionMs),
      context: meanResolutionMs === null ? "No resolved incidents" : `${formatNumber(resolved.length)} resolved`,
      tooltip: "Average elapsed time from detection to resolution for incidents resolved in range. Unavailable when none resolved.",
    },
  ];

  const list = queryList(scoped, {
    filters: [
      (incident) => !filters.status || incident.status === filters.status,
      (incident) => !filters.severity || incident.severity === filters.severity,
      (incident) => !filters.component || incident.component === filters.component,
    ].filter(Boolean),
    search: filters.search ?? "",
    searchFields: ["title", "summary", "component", "componentLabel", "id"],
    sort,
    sorters: {
      startedAt: "startedAt",
      severity: (incident) => Object.keys(SEVERITY).indexOf(incident.severity),
      status: (incident) => (incident.status === INCIDENT_STATUS.OPEN ? 0 : 1),
      component: "componentLabel",
    },
    page,
    pageSize,
  });

  return {
    generatedAt: snapshot.clock,
    simulated: snapshot.simulated,
    range: { key: range.key, label: range.label, from, to, bucketMinutes: range.bucketMinutes },
    scope: { customerId, customerName: customerId ? snapshot.customers.find((customer) => customer.id === customerId)?.name ?? null : null },
    telemetry,
    kpis,
    summary: {
      total: scoped.length,
      open: open.length,
      resolved: resolved.length,
      criticalOpen,
      openShare: ratePercent(open.length, scoped.length),
      meanResolutionMs,
    },
    incidents: list,
    facets: {
      status: Object.values(INCIDENT_STATUS).map((value) => ({ value, label: INCIDENT_STATUS_LABEL[value] })),
      severity: Object.values(SEVERITY).map((value) => ({ value, label: SEVERITY_LABEL[value] })),
      component: [...new Set(scoped.map((incident) => incident.component))].map((value) => ({ value, label: COMPONENT_LABEL[value] ?? value })),
    },
  };
}

/** One incident with its detection and resolution events. */
export function buildIncidentDetail(snapshot, incidentId) {
  const incident = snapshot.incidents.find((item) => item.id === incidentId) ?? null;
  if (!incident) return null;
  return {
    incident: {
      ...incident,
      componentLabel: COMPONENT_LABEL[incident.component] ?? incident.component,
      statusLabel: INCIDENT_STATUS_LABEL[incident.status] ?? incident.status,
      severityLabel: SEVERITY_LABEL[incident.severity] ?? incident.severity,
      detectedByLabel: INCIDENT_DETECTION_LABEL[incident.detectedBy] ?? incident.detectedBy,
      durationMs: (incident.resolvedAt ?? snapshot.clock) - incident.startedAt,
    },
    events: incidentEvents(snapshot, incidentId),
  };
}

function formatResolution(ms) {
  if (ms === null || ms === undefined) return "—";
  const minutes = ms / 60_000;
  if (minutes < 60) return `${formatNumber(Math.round(minutes))}m`;
  return `${formatNumber(Math.round((minutes / 60) * 10) / 10)}h`;
}