import { CHART_COLORS } from "../../chart-theme.js";
import { SEVERITY_LABEL, SEVERITY_ORDER, getRange } from "../contracts.js";
import { countBy, distribution, queryList, telemetryBlock, windowFor } from "./shared.js";

const SEVERITY_COLORS = {
  debug: CHART_COLORS.slate,
  information: CHART_COLORS.blue,
  warning: CHART_COLORS.amber,
  error: CHART_COLORS.orange,
  critical: CHART_COLORS.red,
};

/**
 * Historical structured logs.
 *
 * Distinct from Live Events (continuously arriving operations), Security Audit
 * (append-only authentication records) and Error Groups (aggregated defects):
 * this surface is for querying retained structured entries. Entries reference
 * the same underlying events rather than duplicating them.
 */
export function buildLogs(
  snapshot,
  { rangeKey = "24h", filters = {}, sort = { key: "timestamp", dir: "desc" }, page = 1, pageSize = 25, realNow = Date.now(), staleAfterMs = 180_000 } = {},
) {
  const range = getRange(rangeKey);
  const { from, to } = windowFor(range, snapshot.clock);
  const telemetry = telemetryBlock(snapshot, { realNow, staleAfterMs });

  const scoped = snapshot.logs.filter((log) => log.timestamp >= from && log.timestamp <= to);
  const filtered = queryList(scoped, {
    filters: [
      filters.severity ? (log) => log.severity === filters.severity : null,
      filters.source ? (log) => log.source === filters.source : null,
      filters.component ? (log) => log.component === filters.component : null,
      filters.clinic ? (log) => log.customerId === filters.clinic : null,
      filters.deviceId ? (log) => log.deviceId === filters.deviceId : null,
      filters.errorCode ? (log) => log.errorCode === filters.errorCode : null,
      filters.correlationId ? (log) => log.correlationId === filters.correlationId : null,
      filters.minSeverity ? (log) => (SEVERITY_ORDER[log.severity] ?? 0) >= (SEVERITY_ORDER[filters.minSeverity] ?? 0) : null,
    ].filter(Boolean),
    search: filters.search ?? "",
    searchFields: ["message", "eventType", "correlationId", "requestId", "syncRunId", "deviceId", "errorCode"],
    sort,
    page,
    pageSize,
  });

  const errors = scoped.filter((log) => log.severity === "error" || log.severity === "critical");

  return {
    generatedAt: snapshot.clock,
    simulated: snapshot.simulated,
    range: { key: range.key, label: range.label, from, to, bucketMinutes: range.bucketMinutes },
    telemetry,
    logs: filtered,
    summary: {
      total: scoped.length,
      filtered: filtered.total,
      errors: errors.length,
      sources: new Set(scoped.map((log) => log.source)).size,
      newestAt: scoped[0]?.timestamp ?? null,
      retained: snapshot.logs.length,
    },
    charts: {
      severities: distribution(
        countBy(scoped, "severity"),
        (key) => SEVERITY_LABEL[key] ?? key,
        (key) => SEVERITY_COLORS[key] ?? CHART_COLORS.slate,
      ),
      sources: distribution(countBy(scoped, "source"), (key) => key, () => CHART_COLORS.blue),
    },
    facets: {
      severities: Object.values(SEVERITY_LABEL).length > 0 ? ["debug", "information", "warning", "error", "critical"].map((value) => ({ value, label: SEVERITY_LABEL[value] })) : [],
      sources: [...new Set(snapshot.logs.map((log) => log.source))].map((value) => ({ value, label: value })),
      components: [...new Set(snapshot.logs.map((log) => log.component))].map((value) => ({ value, label: value })),
      errorCodes: [...new Set(snapshot.logs.map((log) => log.errorCode).filter(Boolean))].map((value) => ({ value, label: value })),
      clinics: snapshot.customers.map((customer) => ({ value: customer.id, label: customer.name })),
    },
  };
}

/** Related log entries and events sharing a correlation, request or run identifier. */
export function relatedLogs(snapshot, log) {
  if (!log) return { logs: [], events: [] };
  const logs = snapshot.logs
    .filter(
      (entry) =>
        entry.id !== log.id &&
        ((log.correlationId && entry.correlationId === log.correlationId) ||
          (log.requestId && entry.requestId === log.requestId) ||
          (log.syncRunId && entry.syncRunId === log.syncRunId) ||
          (log.deviceId && entry.deviceId === log.deviceId)),
    )
    .slice(0, 12);
  const events = snapshot.events
    .filter((event) => (log.correlationId && event.correlationId === log.correlationId) || (log.errorCode && event.errorCode === log.errorCode))
    .slice(0, 10);
  return { logs, events };
}