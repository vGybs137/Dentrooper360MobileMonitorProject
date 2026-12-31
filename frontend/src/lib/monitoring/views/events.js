import { COMPONENT, COMPONENT_LABEL, SEVERITY, SEVERITY_LABEL, SEVERITY_ORDER } from "../contracts.js";
import { countBy, queryList, telemetryBlock } from "./shared.js";

/** Component sources the live feed can receive events from. */
export const EVENT_SOURCES = [
  COMPONENT.AUTH_SERVICE,
  COMPONENT.BACKEND_API,
  COMPONENT.SYNC_ENGINE,
  COMPONENT.WINDOWS_SERVICE,
  COMPONENT.MOBILE_APP,
  COMPONENT.REMOTE_DATABASE,
  COMPONENT.OUTBOX_QUEUE,
];

export const SEVERITY_LEVELS = [SEVERITY.DEBUG, SEVERITY.INFORMATION, SEVERITY.WARNING, SEVERITY.ERROR, SEVERITY.CRITICAL];

/**
 * Live events view model.
 *
 * The feed renders from a bounded buffer. Pausing the *view* never pauses the
 * simulated system: the engine keeps ticking and the buffer keeps moving.
 */
export function buildLiveEvents(snapshot, options = {}) {
  const {
    filters = {},
    page = 1,
    pageSize = 50,
    staleAfterMs = 180_000,
    realNow = Date.now(),
  } = options;

  const severities = filters.severities ?? [];
  const sources = filters.sources ?? [];
  const now = snapshot.clock;

  const filtered = snapshot.events.filter((event) => {
    if (severities.length > 0 && !severities.includes(event.severity)) return false;
    if (sources.length > 0 && !sources.includes(event.component)) return false;
    if (filters.customerId && event.customerId !== filters.customerId) return false;
    if (filters.eventType && event.eventType !== filters.eventType) return false;
    if (filters.minSeverity && SEVERITY_ORDER[event.severity] < SEVERITY_ORDER[filters.minSeverity]) return false;
    return true;
  });

  const list = queryList(filtered, {
    search: filters.search ?? "",
    searchFields: ["message", "eventType", "errorCode", "correlationId", "source", "instanceId"],
    sort: { key: "timestamp", dir: "desc" },
    sorters: { timestamp: "timestamp" },
    page,
    pageSize,
  });

  const severityCounts = SEVERITY_LEVELS.map((severity) => ({
    key: severity,
    label: SEVERITY_LABEL[severity],
    count: filtered.filter((event) => event.severity === severity).length,
  }));

  const sourceCounts = EVENT_SOURCES.map((component) => ({
    key: component,
    label: COMPONENT_LABEL[component] ?? component,
    count: filtered.filter((event) => event.component === component).length,
  }));

  const correlationIndex = new Map();
  for (const event of filtered) {
    if (!event.correlationId) continue;
    const bucket = correlationIndex.get(event.correlationId) ?? [];
    bucket.push(event);
    correlationIndex.set(event.correlationId, bucket);
  }
  const correlations = [...correlationIndex.entries()]
    .filter(([, events]) => events.length > 1)
    .map(([id, events]) => ({ id, count: events.length, events: events.slice(0, 12), latestAt: Math.max(...events.map((event) => event.timestamp)) }))
    .sort((a, b) => b.latestAt - a.latestAt)
    .slice(0, 12);

  return {
    generatedAt: now,
    telemetry: telemetryBlock(snapshot, { realNow, staleAfterMs }),
    events: list,
    total: filtered.length,
    buffer: snapshot.events.length,
    severityCounts,
    sourceCounts,
    correlations,
    counts: {
      errors: filtered.filter((event) => SEVERITY_ORDER[event.severity] >= SEVERITY_ORDER[SEVERITY.ERROR]).length,
      warnings: filtered.filter((event) => event.severity === SEVERITY.WARNING).length,
      critical: filtered.filter((event) => event.severity === SEVERITY.CRITICAL).length,
    },
    facets: {
      severities: severityCounts.map((entry) => ({ value: entry.key, label: entry.label, count: entry.count })),
      sources: sourceCounts.map((entry) => ({ value: entry.key, label: entry.label, count: entry.count })),
      eventTypes: countBy(snapshot.events, "eventType").map((entry) => ({ value: entry.key, count: entry.count })),
    },
    clinicsForFilter: snapshot.customers.map((customer) => ({ id: customer.id, name: customer.name })),
  };
}

/** Events sharing a correlation ID with the selected one. */
export function relatedEvents(snapshot, event, limit = 10) {
  if (!event?.correlationId) return [];
  return snapshot.events.filter((item) => item.id !== event.id && item.correlationId === event.correlationId).slice(0, limit);
}