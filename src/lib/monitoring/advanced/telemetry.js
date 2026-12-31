import { ADVANCED_LIMITS, TELEMETRY_ISSUE, TELEMETRY_PIPELINE_STATE, TELEMETRY_SOURCE_STATE } from "../contracts.js";
import { hash01, hashString, intBetween } from "../random.js";

/**
 * Telemetry pipeline health.
 *
 * The monitoring platform's own collection is monitored here, separately from
 * the systems it observes. A missing heartbeat from a component and a stalled
 * ingestion pipeline look identical from the outside, so the pipeline state is
 * always stated explicitly and a pipeline outage never marks a component as
 * stopped.
 */

const SOURCES = [
  { key: "mobile_app", label: "Mobile application", baselineEps: 34, samplingRate: 0.65 },
  { key: "backend_api", label: "Backend API", baselineEps: 96, samplingRate: 1 },
  { key: "windows_service", label: "Windows synchronization service", baselineEps: 21, samplingRate: 1 },
  { key: "sync_engine", label: "Synchronization engine", baselineEps: 18, samplingRate: 1 },
  { key: "remote_database", label: "Remote SQL Server", baselineEps: 12, samplingRate: 0.8 },
  { key: "core_database", label: "Core SQL Server", baselineEps: 9, samplingRate: 0.8 },
  { key: "traces", label: "Distributed traces", baselineEps: 6, samplingRate: 0.25 },
  { key: "crashes", label: "Crash reports", baselineEps: 1.2, samplingRate: 1 },
  { key: "usage", label: "Usage analytics", baselineEps: 3.4, samplingRate: 1 },
];

export const TELEMETRY_SOURCES = SOURCES.map((source) => source.key);

export function initTelemetry(engine, now) {
  const sources = SOURCES.map((source) => {
    const seed = hashString(`telemetry:${source.key}`);
    return {
      key: source.key,
      label: source.label,
      baselineEps: source.baselineEps,
      samplingRate: source.samplingRate,
      lastReceivedAt: now - intBetween(() => hash01(seed, 3), 2_000, 90_000),
      eventsPerSecond: source.baselineEps,
      accepted: Math.round(source.baselineEps * 3_600),
      rejected: Math.round(source.baselineEps * 3_600 * 0.004),
      dropped: Math.round(source.baselineEps * 3_600 * 0.002),
      duplicate: Math.round(source.baselineEps * 3_600 * 0.003),
      latencyMs: 180 + hash01(seed, 5) * 260,
      deliveryDelayMs: 900 + hash01(seed, 7) * 2_400,
      schemaIssues: hash01(seed, 9) > 0.85 ? 1 : 0,
      clockSkewMs: Math.round((hash01(seed, 11) - 0.5) * 1_400),
      coveragePct: 92 + hash01(seed, 13) * 8,
      processingLatencyMs: 120 + hash01(seed, 15) * 180,
    };
  });

  engine.advanced.telemetry = {
    sources,
    series: [],
    issues: [],
    state: TELEMETRY_PIPELINE_STATE.HEALTHY,
    storageMb: 1_840,
    eventsPerSecond: sources.reduce((sum, source) => sum + source.eventsPerSecond, 0),
    pendingBacklog: 0,
    lastEventAt: now,
  };

  for (let index = 0; index < 60; index += 1) {
    const t = now - (60 - index) * 60_000;
    const accepted = Math.round(sources.reduce((sum, source) => sum + source.baselineEps, 0) * 60 * (0.92 + hash01(engine.seed, index) * 0.16));
    engine.advanced.telemetry.series.push({
      t,
      accepted,
      rejected: Math.round(accepted * 0.004),
      dropped: Math.round(accepted * 0.002),
      duplicate: Math.round(accepted * 0.003),
      backlog: Math.round(hash01(engine.seed, index + 40) * 220),
      latencyMs: Math.round(220 + hash01(engine.seed, index + 80) * 180),
      deliveryDelayMs: Math.round(1_100 + hash01(engine.seed, index + 120) * 1_800),
      eventsPerSecond: Math.round(accepted / 60),
    });
  }
}

function flagsOf(engine) {
  return engine.advanced?.flags ?? {};
}

export function tickTelemetry(engine, random) {
  const telemetry = engine.advanced.telemetry;
  if (!telemetry) return;
  const flags = flagsOf(engine);
  const outage = Boolean(flags.telemetryOutage);
  const backlog = Boolean(flags.telemetryBacklog);
  const duplicate = Boolean(flags.duplicateTelemetry);
  const delayed = Boolean(flags.delayedTelemetry);
  const outOfOrder = Boolean(flags.outOfOrderEvents);

  const totalEps = telemetry.sources.reduce((sum, source) => sum + source.eventsPerSecond, 0);
  const accepted = outage ? 0 : Math.round(totalEps * 60 * (0.95 + random() * 0.1));
  const pendingBacklog = outage ? telemetry.pendingBacklog + Math.round(totalEps * 60) : backlog ? Math.round(totalEps * 60 * 2.4) : Math.max(0, Math.round(telemetry.pendingBacklog * 0.4));

  telemetry.pendingBacklog = pendingBacklog;
  telemetry.eventsPerSecond = totalEps;
  telemetry.lastEventAt = outage ? telemetry.lastEventAt : engine.clock;
  telemetry.storageMb = Math.round(telemetry.storageMb + accepted / 9_000);
  telemetry.state = outage
    ? TELEMETRY_PIPELINE_STATE.UNAVAILABLE
    : backlog || delayed || duplicate
      ? TELEMETRY_PIPELINE_STATE.DEGRADED
      : TELEMETRY_PIPELINE_STATE.HEALTHY;

  telemetry.series = [
    ...telemetry.series,
    {
      t: engine.clock,
      accepted,
      rejected: Math.round(accepted * (flags.telemetryOutage ? 0.02 : 0.004)),
      dropped: Math.round(accepted * (backlog ? 0.014 : 0.002)),
      duplicate: Math.round(accepted * (duplicate ? 0.09 : 0.003)),
      backlog: pendingBacklog,
      latencyMs: Math.round(220 + (backlog ? 1_400 : 0) + random() * 160),
      deliveryDelayMs: Math.round(1_100 + (delayed ? 7_200 : 0) + (backlog ? 2_400 : 0) + random() * 900),
      eventsPerSecond: Math.round(accepted / 60),
    },
  ].slice(-ADVANCED_LIMITS.telemetryPoints);

  for (const source of telemetry.sources) {
    if (!outage) {
      source.lastReceivedAt = engine.clock - intBetween(random, 500, 40_000);
      source.accepted += Math.round(source.eventsPerSecond * 60 * (0.94 + random() * 0.12));
      source.rejected += Math.round(source.eventsPerSecond * 60 * (outOfOrder ? 0.018 : 0.004));
      source.dropped += Math.round(source.eventsPerSecond * 60 * (backlog ? 0.02 : 0.002));
      source.duplicate += Math.round(source.eventsPerSecond * 60 * (duplicate ? 0.12 : 0.003));
      source.latencyMs = Math.round(source.latencyMs * 0.7 + (backlog ? 1_600 : 220 + random() * 240) * 0.3);
      source.deliveryDelayMs = Math.round(source.deliveryDelayMs * 0.7 + (delayed ? 9_400 : 1_200 + random() * 2_000) * 0.3);
      source.clockSkewMs = Math.round((outOfOrder ? 4_200 : 300) * (random() - 0.5) * 2);
      source.coveragePct = Math.max(48, Math.min(100, source.coveragePct + (outage ? -2.4 : 0.15)));
    } else {
      source.coveragePct = Math.max(12, source.coveragePct - 1.8);
    }
  }

  const issueSet = new Set();
  if (backlog || pendingBacklog > 5_000) issueSet.add(TELEMETRY_ISSUE.BACKLOG);
  if (duplicate) issueSet.add(TELEMETRY_ISSUE.DUPLICATE);
  if (delayed) issueSet.add(TELEMETRY_ISSUE.DELAYED);
  if (outage) issueSet.add(TELEMETRY_ISSUE.OUTAGE);
  if (outOfOrder) issueSet.add(TELEMETRY_ISSUE.OUT_OF_ORDER);
  if (telemetry.sources.some((source) => source.schemaIssues > 0)) issueSet.add(TELEMETRY_ISSUE.SCHEMA);
  if (telemetry.sources.some((source) => Math.abs(source.clockSkewMs) > 2_000)) issueSet.add(TELEMETRY_ISSUE.CLOCK_SKEW);
  telemetry.issues = [...issueSet];
}

export function sourceState(source, now, pipelineState) {
  if (pipelineState === TELEMETRY_PIPELINE_STATE.UNAVAILABLE) return TELEMETRY_SOURCE_STATE.STALLED;
  if (!source.lastReceivedAt) return TELEMETRY_SOURCE_STATE.SILENT;
  const age = now - source.lastReceivedAt;
  if (age > 30 * 60_000) return TELEMETRY_SOURCE_STATE.SILENT;
  if (age > 5 * 60_000 || source.deliveryDelayMs > 5_000) return TELEMETRY_SOURCE_STATE.DEGRADED;
  return TELEMETRY_SOURCE_STATE.HEALTHY;
}