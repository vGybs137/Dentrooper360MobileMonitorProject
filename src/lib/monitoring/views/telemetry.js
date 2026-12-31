import { CHART_COLORS } from "../../chart-theme.js";
import { formatNumber, formatPercent } from "../../format.js";
import { HEALTH, TELEMETRY_ISSUE, TELEMETRY_ISSUE_LABEL, TELEMETRY_PIPELINE_STATE, TELEMETRY_SOURCE_STATE, TELEMETRY_SOURCE_STATE_LABEL } from "../contracts.js";
import { sourceState } from "../advanced/telemetry.js";
import { telemetryBlock } from "./shared.js";

const STATE_COLORS = {
  [TELEMETRY_SOURCE_STATE.HEALTHY]: CHART_COLORS.green,
  [TELEMETRY_SOURCE_STATE.DEGRADED]: CHART_COLORS.amber,
  [TELEMETRY_SOURCE_STATE.STALLED]: CHART_COLORS.red,
  [TELEMETRY_SOURCE_STATE.SILENT]: CHART_COLORS.slate,
};

/**
 * Telemetry pipeline health.
 *
 * Deliberately separate from the health of the monitored estate: when the
 * pipeline is unavailable the monitored components are NOT marked stopped,
 * because a silent component and a broken collector are indistinguishable from
 * the collector's own telemetry.
 */
export function buildTelemetryHealth(snapshot, { realNow = Date.now(), staleAfterMs = 180_000 } = {}) {
  const telemetry = telemetryBlock(snapshot, { realNow, staleAfterMs });
  const pipeline = snapshot.telemetryHealth;
  if (!pipeline) {
    return {
      generatedAt: snapshot.clock,
      simulated: snapshot.simulated,
      telemetry,
      state: TELEMETRY_PIPELINE_STATE.UNAVAILABLE,
      available: false,
      kpis: [],
      series: [],
      sources: [],
      issues: [],
    };
  }

  const now = snapshot.clock;
  const sources = pipeline.sources.map((source) => {
    const state = sourceState(source, now, pipeline.state);
    return {
      ...source,
      state,
      stateLabel: TELEMETRY_SOURCE_STATE_LABEL[state],
      color: STATE_COLORS[state],
      ageMs: source.lastReceivedAt ? now - source.lastReceivedAt : null,
    };
  });

  const totals = sources.reduce(
    (accumulator, source) => ({
      accepted: accumulator.accepted + source.accepted,
      rejected: accumulator.rejected + source.rejected,
      dropped: accumulator.dropped + source.dropped,
      duplicate: accumulator.duplicate + source.duplicate,
    }),
    { accepted: 0, rejected: 0, dropped: 0, duplicate: 0 },
  );
  const ingested = totals.accepted + totals.rejected + totals.dropped;
  const errorRate = ingested > 0 ? ((totals.rejected + totals.dropped) / ingested) * 100 : null;
  const latency = sources.length > 0 ? sources.reduce((sum, source) => sum + source.latencyMs, 0) / sources.length : null;
  const delay = sources.length > 0 ? Math.max(...sources.map((source) => source.deliveryDelayMs)) : null;
  const coverage = sources.length > 0 ? sources.reduce((sum, source) => sum + source.coveragePct, 0) / sources.length : null;
  const sampling = sources.length > 0 ? (sources.reduce((sum, source) => sum + source.samplingRate, 0) / sources.length) * 100 : null;
  const unavailable = pipeline.state === TELEMETRY_PIPELINE_STATE.UNAVAILABLE;
  const silentSources = sources.filter((source) => source.state === TELEMETRY_SOURCE_STATE.SILENT).length;

  const monitoredSilent = {
    services: (snapshot.services ?? []).filter((service) => service.lastHeartbeatAt && now - service.lastHeartbeatAt > 6 * 60_000).length,
    devices: (snapshot.devices ?? []).filter((device) => !device.lastTelemetryAt || now - device.lastTelemetryAt > 15 * 60_000).length,
  };

  const kpis = [
    {
      id: "state",
      label: "Pipeline state",
      value: pipeline.state === TELEMETRY_PIPELINE_STATE.HEALTHY ? 1 : 0,
      display: pipeline.state === TELEMETRY_PIPELINE_STATE.HEALTHY ? "Healthy" : pipeline.state === TELEMETRY_PIPELINE_STATE.DEGRADED ? "Degraded" : "Unavailable",
      context: `${sources.length} sources`,
      state: unavailable ? HEALTH.UNREACHABLE : pipeline.state === TELEMETRY_PIPELINE_STATE.DEGRADED ? HEALTH.DEGRADED : HEALTH.HEALTHY,
      tooltip: "The monitoring platform's own collection path. A failure here is never reported as a failure of a monitored component.",
    },
    { id: "eps", label: "Incoming events / second", value: pipeline.eventsPerSecond, display: formatNumber(pipeline.eventsPerSecond), context: unavailable ? "Ingestion stopped" : "Across all sources", tooltip: "Events accepted per second by the ingestion endpoint." },
    { id: "accepted", label: "Accepted events", value: totals.accepted, display: formatNumber(totals.accepted), context: `${formatNumber(totals.rejected)} rejected`, tooltip: "Events accepted by the pipeline since the window opened." },
    { id: "error_rate", label: "Ingestion error rate", value: errorRate, display: errorRate === null ? "No samples" : formatPercent(errorRate, 2), context: `${formatNumber(totals.dropped)} dropped`, state: errorRate === null ? HEALTH.UNKNOWN : errorRate > 5 ? HEALTH.UNHEALTHY : errorRate > 1 ? HEALTH.DEGRADED : HEALTH.HEALTHY, tooltip: "Rejected plus dropped events divided by all received events." },
    { id: "latency", label: "Ingestion latency", value: latency, display: `${formatNumber(Math.round(latency ?? 0))} ms`, context: "Average across sources", state: (latency ?? 0) > 2_000 ? HEALTH.DEGRADED : HEALTH.HEALTHY, tooltip: "Time from receipt to processing acknowledgement." },
    { id: "delay", label: "Delivery delay", value: delay, display: `${formatNumber(Math.round((delay ?? 0) / 1_000))} s`, context: "Worst source", state: (delay ?? 0) > 5_000 ? HEALTH.DEGRADED : HEALTH.HEALTHY, tooltip: "Difference between the event's own timestamp and the time the pipeline received it." },
    { id: "backlog", label: "Pending backlog", value: pipeline.pendingBacklog, display: formatNumber(pipeline.pendingBacklog), context: "Queued for processing", state: pipeline.pendingBacklog > 5_000 ? HEALTH.UNHEALTHY : pipeline.pendingBacklog > 500 ? HEALTH.DEGRADED : HEALTH.HEALTHY, tooltip: "Events received but not yet processed." },
    { id: "duplicate", label: "Duplicate events", value: totals.duplicate, display: formatNumber(totals.duplicate), context: `${formatNumber(totals.accepted)} accepted`, state: totals.duplicate > totals.accepted * 0.02 ? HEALTH.DEGRADED : HEALTH.HEALTHY, tooltip: "Re-deliveries deduplicated by event identifier." },
    { id: "coverage", label: "Reporting coverage", value: coverage, display: coverage === null ? "Unknown" : formatPercent(coverage, 1), context: `${silentSources} silent sources`, state: coverage === null ? HEALTH.UNKNOWN : coverage < 80 ? HEALTH.UNHEALTHY : coverage < 95 ? HEALTH.DEGRADED : HEALTH.HEALTHY, tooltip: "Share of registered instances that reported inside the expected interval." },
    { id: "sampling", label: "Sampling rate", value: sampling, display: sampling === null ? "Unknown" : formatPercent(sampling, 0), context: "Traces sampled at 25%", tooltip: "Average sampling applied by collectors before delivery." },
    { id: "storage", label: "Monitoring storage", value: pipeline.storageMb, display: `${formatNumber(pipeline.storageMb)} MB`, context: "Retention 14 days", tooltip: "Storage consumed by monitoring data." },
  ];

  const issues = (pipeline.issues ?? []).map((issue) => ({ key: issue, label: TELEMETRY_ISSUE_LABEL[issue] ?? issue }));

  return {
    generatedAt: snapshot.clock,
    simulated: snapshot.simulated,
    telemetry,
    state: pipeline.state,
    available: true,
    unavailable,
    componentsMarkedStopped: false,
    caveat: unavailable
      ? "Ingestion is unavailable. Monitored components are not marked stopped: their silence may be caused by an outage, a network disruption or this ingestion failure."
      : "A missing heartbeat from a component may be a component outage, a network disruption or an ingestion failure. The pipeline state above separates the two.",
    kpis,
    summary: { ...totals, errorRate, latency, delay, coverage, sampling, backlog: pipeline.pendingBacklog, silentSources },
    series: (pipeline.series ?? []).map((point) => ({
      t: point.t,
      accepted: point.accepted,
      rejected: point.rejected,
      dropped: point.dropped,
      duplicate: point.duplicate,
      backlog: point.backlog,
      latencyMs: point.latencyMs,
      deliveryDelayMs: point.deliveryDelayMs,
      eventsPerSecond: point.eventsPerSecond,
    })),
    sources,
    issues,
    monitoredSilent,
    facets: {
      states: Object.entries(TELEMETRY_SOURCE_STATE_LABEL).map(([value, label]) => ({ value, label })),
      issues: Object.entries(TELEMETRY_ISSUE_LABEL).map(([value, label]) => ({ value, label })),
    },
    issueKeys: Object.values(TELEMETRY_ISSUE),
  };
}