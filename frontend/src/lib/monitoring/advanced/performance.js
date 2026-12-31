import {
  ADVANCED_LIMITS,
  CONTENTION_TYPE,
  DB_ENGINE,
  QUERY_FINGERPRINTS,
  SPAN_COMPONENT,
  USAGE_MODULE,
} from "../contracts.js";
import { createRandom, hash01, hashString, intBetween, pick, pickWeighted } from "../random.js";

/**
 * Advanced mobile and database performance.
 *
 * Rendering samples carry their device's refresh rate, because a 120 Hz device
 * and a 60 Hz device have different frame budgets and must not share a
 * threshold. Query percentiles are computed from generated samples, never
 * averaged from other percentiles.
 */

const REFRESH_RATES = [60, 60, 90, 120];

const MODULE_WEIGHTS = [
  { key: USAGE_MODULE.CALENDAR, weight: 34 },
  { key: USAGE_MODULE.PATIENTS, weight: 22 },
  { key: USAGE_MODULE.STARTUP, weight: 12 },
  { key: USAGE_MODULE.PAYMENTS, weight: 9 },
  { key: USAGE_MODULE.RECALLS, weight: 8 },
  { key: USAGE_MODULE.SETTINGS, weight: 6 },
  { key: USAGE_MODULE.AUTHENTICATION, weight: 5 },
  { key: USAGE_MODULE.SYNCHRONIZATION, weight: 4 },
];

const QUERY_BASE_MS = {
  q_appointments_by_range: 84,
  q_appointments_upsert: 146,
  q_patients_search: 96,
  q_patient_update: 74,
  q_payments_insert: 62,
  q_payments_summary: 118,
  q_recalls_due: 88,
  q_outbox_select: 42,
  q_core_merge: 168,
  q_core_ack: 38,
  q_sqlite_appointments: 18,
  q_sqlite_outbox: 12,
};

export function percentileOf(samples, p) {
  if (!samples || samples.length === 0) return null;
  const sorted = [...samples].sort((a, b) => a - b);
  const rank = Math.ceil((p / 100) * sorted.length) - 1;
  return sorted[Math.min(sorted.length - 1, Math.max(0, rank))];
}

function engineMatches(engineKind, component) {
  if (engineKind === DB_ENGINE.REMOTE_SQLSERVER) return component === SPAN_COMPONENT.REMOTE_DB;
  if (engineKind === DB_ENGINE.CORE_SQLSERVER) return component === SPAN_COMPONENT.CORE_DB;
  return component === SPAN_COMPONENT.MOBILE_DB;
}

function recompute(aggregate, samples) {
  const executions = aggregate.executions;
  const p50 = percentileOf(samples, 50);
  const p95 = percentileOf(samples, 95);
  const p99 = percentileOf(samples, 99);
  const maxDurationMs = Math.max(...samples);
  const average = samples.reduce((sum, value) => sum + value, 0) / samples.length;
  return {
    ...aggregate,
    samples: samples.length,
    p50,
    p95,
    p99,
    maxDurationMs,
    avgDurationMs: Math.round(average * 10) / 10,
    totalDurationMs: Math.round(average * executions),
  };
}

function createAggregate(instance, fingerprint, random, now) {
  const base = QUERY_BASE_MS[fingerprint.fingerprint] ?? 90;
  const engineFactor = instance.engine === DB_ENGINE.CORE_SQLSERVER ? 1.35 : instance.engine === DB_ENGINE.MOBILE_SQLITE ? 0.24 : 1;
  const executions = intBetween(random, 40, 960);
  const samples = Array.from({ length: 24 }, () => Math.max(1, Math.round(base * engineFactor * (0.7 + random() * 0.9))));
  const aggregate = {
    fingerprint: fingerprint.fingerprint,
    operation: fingerprint.operation,
    category: fingerprint.category,
    table: fingerprint.table,
    instanceId: instance.id,
    instanceName: instance.name,
    engine: instance.engine,
    component: fingerprint.component,
    customerId: instance.customerId ?? null,
    executions,
    failures: Math.round(executions * (0.002 + random() * 0.012)),
    timeouts: random() > 0.86 ? intBetween(random, 1, 6) : 0,
    lastSeenAt: now - intBetween(random, 5_000, 900_000),
    samples: samples.length,
  };
  return recompute(aggregate, samples);
}

function queryInstances(engine) {
  const instances = engine.dbInstances ?? [];
  const mobile = {
    id: "db_mobile_aggregate",
    name: "Mobile SQLite (aggregate)",
    engine: DB_ENGINE.MOBILE_SQLITE,
    customerId: null,
  };
  return [...instances, mobile];
}

export function initPerformance(engine, now) {
  const random = createRandom((engine.seed ^ 0x9e3779b9) >>> 0);
  engine.advanced.renderSeq = 0;
  engine.advanced.resourceSeq = 0;
  engine.advanced.featureSeq = 0;
  engine.advanced.querySeq = 0;
  engine.advanced.contentionSeq = 0;
  engine.advanced.rendering = [];
  engine.advanced.resources = [];
  engine.advanced.features = [];
  engine.advanced.contention = [];

  engine.advanced.dbEfficiency = queryInstances(engine).map((instance) => {
    const seed = hashString(`efficiency:${instance.id}`);
    return {
      instanceId: instance.id,
      instanceName: instance.name,
      engine: instance.engine,
      indexUsagePct: 82 + hash01(seed, 3) * 16,
      missingIndexCandidates: Math.round(hash01(seed, 5) * 4),
      planChanges24h: Math.round(hash01(seed, 7) * 3),
      growthGb7d: Math.round(hash01(seed, 9) * 12 * 10) / 10,
      storagePressure: hash01(seed, 11) > 0.78,
      resourceUtilisation: 32 + hash01(seed, 13) * 48,
      indexUsageSource: instance.engine === DB_ENGINE.MOBILE_SQLITE ? "derived" : "extension",
    };
  });

  engine.advanced.queryAggregates = [];
  for (const instance of queryInstances(engine)) {
    for (const fingerprint of QUERY_FINGERPRINTS.filter((entry) => engineMatches(instance.engine, entry.component))) {
      engine.advanced.queryAggregates.push(createAggregate(instance, fingerprint, random, now));
    }
  }

  for (let index = 0; index < 90; index += 1) {
    pushRendering(engine, createRenderingSample(engine, random, { at: now - intBetween(random, 20_000, 6 * 3_600_000) }));
  }
  for (let index = 0; index < 60; index += 1) {
    pushResource(engine, createResourceSample(engine, random, { at: now - intBetween(random, 20_000, 6 * 3_600_000) }));
  }
  for (let index = 0; index < 80; index += 1) {
    pushFeature(engine, createFeatureSample(engine, random, { at: now - intBetween(random, 20_000, 6 * 3_600_000) }));
  }
}

export function createRenderingSample(engine, random, { at }) {
  const device = pick(random, engine.devices);
  const seed = hashString(`render:${device.id}`);
  const refreshRateHz = REFRESH_RATES[Math.floor(hash01(seed, 3) * REFRESH_RATES.length)];
  const budget = 1000 / refreshRateHz;
  const module = pickWeighted(random, MODULE_WEIGHTS).key;
  const flags = engine.advanced.flags ?? {};
  const calendarPenalty = module === USAGE_MODULE.CALENDAR && flags.calendarScrollRegression ? 2.35 : 1;
  const startupPenalty = module === USAGE_MODULE.STARTUP && flags.startupRegression ? 1.7 : 1;
  const memoryPenalty = flags.memoryPressure ? 1.35 : 1;
  const frameDurationMs = Math.round(budget * (0.94 + random() * 0.2) * calendarPenalty * startupPenalty * memoryPenalty * 10) / 10;
  const frames = intBetween(random, 60, 260);
  const slowFrames = Math.round(frames * Math.min(0.85, Math.max(0.01, (frameDurationMs / budget - 1) * 0.4)));
  const frozenFrames = frameDurationMs > 700 ? intBetween(random, 1, 4) : 0;

  engine.advanced.renderSeq += 1;
  return {
    id: `rnd_${(0x6e000 + engine.advanced.renderSeq).toString(16)}`,
    platform: device.platform,
    appVersion: device.version ?? "4.8.2",
    deviceId: device.id,
    refreshRateHz,
    fps: Math.round(Math.min(refreshRateHz, 1000 / frameDurationMs) * 10) / 10,
    frameDurationMs,
    frameCount: frames,
    slowFrames,
    droppedFrames: Math.round(slowFrames * 0.72),
    frozenFrames,
    mainThreadStallMs: Math.round(frameDurationMs * (1.2 + random() * 3)),
    jsThreadStallMs: Math.round(frameDurationMs * (0.6 + random() * 2)),
    freezes: frozenFrames > 0 ? intBetween(random, 1, 3) : 0,
    module,
    occurredAt: at,
  };
}

export function createResourceSample(engine, random, { at }) {
  const device = pick(random, engine.devices);
  const flags = engine.advanced.flags ?? {};
  const base = 240 + Math.round(random() * 320);
  const memoryMb = Math.round(base * (flags.memoryPressure ? 1.85 : 1));
  engine.advanced.resourceSeq += 1;
  return {
    id: `res_${(0x7f000 + engine.advanced.resourceSeq).toString(16)}`,
    platform: device.platform,
    appVersion: device.version ?? "4.8.2",
    deviceId: device.id,
    memoryMb,
    peakMemoryMb: Math.round(memoryMb * (1.18 + random() * 0.22)),
    cpuPct: Math.round((6 + random() * 22) * (flags.memoryPressure ? 1.7 : 1) * 10) / 10,
    pressure: Boolean(flags.memoryPressure) || memoryMb > 700,
    terminated: Boolean(flags.memoryPressure) && random() > 0.72,
    occurredAt: at,
  };
}

export function createFeatureSample(engine, random, { at }) {
  const device = pick(random, engine.devices);
  const module = pickWeighted(random, MODULE_WEIGHTS).key;
  const flags = engine.advanced.flags ?? {};
  const calendarPenalty = module === USAGE_MODULE.CALENDAR && flags.calendarScrollRegression ? 1.9 : 1;
  const startupPenalty = module === USAGE_MODULE.STARTUP && flags.startupRegression ? 1.65 : 1;
  const baseByModule = {
    startup: 820,
    authentication: 640,
    calendar: 460,
    patients: 380,
    payments: 420,
    recalls: 300,
    settings: 180,
    synchronization: 1_240,
  };
  const durationMs = Math.round((baseByModule[module] ?? 400) * (0.85 + random() * 0.4) * calendarPenalty * startupPenalty);

  engine.advanced.featureSeq += 1;
  const sample = {
    id: `ftr_${(0x8a000 + engine.advanced.featureSeq).toString(16)}`,
    module,
    durationMs,
    platform: device.platform,
    appVersion: device.version ?? "4.8.2",
    deviceId: device.id,
    occurredAt: at,
  };

  if (module === USAGE_MODULE.CALENDAR) {
    sample.calendar = {
      initialRenderMs: Math.round(durationMs * 0.42),
      pagePreparationMs: Math.round(durationMs * 0.24),
      appointmentRenderMs: Math.round(durationMs * 0.18),
      horizontalScrollP95Ms: Math.round((16 + random() * 12) * calendarPenalty * 10) / 10,
      verticalScrollP95Ms: Math.round((14 + random() * 10) * calendarPenalty * 10) / 10,
      droppedFrames: Math.round(random() * 30 * calendarPenalty),
      appointmentDensity: pick(random, [8, 14, 22, 31, 44]),
    };
  }

  return sample;
}

export function pushRendering(engine, sample) {
  engine.advanced.rendering = [sample, ...engine.advanced.rendering].slice(0, ADVANCED_LIMITS.renderingSamples);
}

export function pushResource(engine, sample) {
  engine.advanced.resources = [sample, ...engine.advanced.resources].slice(0, ADVANCED_LIMITS.resourceSamples);
}

export function pushFeature(engine, sample) {
  engine.advanced.features = [sample, ...engine.advanced.features].slice(0, ADVANCED_LIMITS.featureSamples);
}

export function pushContention(engine, event) {
  engine.advanced.contention = [event, ...engine.advanced.contention].slice(0, ADVANCED_LIMITS.contentionEvents);
}

function createContentionEvent(engine, random, { at }) {
  const instances = (engine.dbInstances ?? []).filter((instance) => instance.engine !== DB_ENGINE.MOBILE_SQLITE);
  const instance = instances.length > 0 ? pick(random, instances) : null;
  const flags = engine.advanced.flags ?? {};
  const type = flags.connectionPoolExhaustion
    ? pick(random, [CONTENTION_TYPE.POOL_EXHAUSTION, CONTENTION_TYPE.TIMEOUT])
    : flags.databaseBlocking
      ? pick(random, [CONTENTION_TYPE.BLOCKING, CONTENTION_TYPE.LOCK_WAIT, CONTENTION_TYPE.LONG_TRANSACTION])
      : pick(random, [CONTENTION_TYPE.LOCK_WAIT, CONTENTION_TYPE.BLOCKING, CONTENTION_TYPE.DEADLOCK]);
  const fingerprints = QUERY_FINGERPRINTS.filter((entry) => engineMatches(instance?.engine ?? DB_ENGINE.REMOTE_SQLSERVER, entry.component));

  engine.advanced.contentionSeq += 1;
  return {
    id: `ctn_${(0x9b000 + engine.advanced.contentionSeq).toString(16)}`,
    instanceId: instance?.id ?? "db_remote_01",
    instanceName: instance?.name ?? "dentrooper-remote-01",
    engine: instance?.engine ?? DB_ENGINE.REMOTE_SQLSERVER,
    customerId: instance?.customerId ?? null,
    type,
    durationMs: intBetween(random, flags.databaseBlocking ? 2_400 : 180, flags.databaseBlocking ? 28_000 : 4_200),
    waitMs: intBetween(random, 40, flags.connectionPoolExhaustion ? 9_000 : 1_800),
    fingerprint: fingerprints.length > 0 ? pick(random, fingerprints).fingerprint : null,
    occurredAt: at,
  };
}

export function tickPerformance(engine, random) {
  const flags = engine.advanced.flags ?? {};

  const renderingCount = intBetween(random, 1, 3);
  for (let index = 0; index < renderingCount; index += 1) {
    pushRendering(engine, createRenderingSample(engine, random, { at: engine.clock - intBetween(random, 0, 3_000) }));
  }

  const resourceCount = intBetween(random, 1, 2);
  for (let index = 0; index < resourceCount; index += 1) {
    pushResource(engine, createResourceSample(engine, random, { at: engine.clock - intBetween(random, 0, 3_000) }));
  }

  const featureCount = intBetween(random, 1, 3);
  for (let index = 0; index < featureCount; index += 1) {
    pushFeature(engine, createFeatureSample(engine, random, { at: engine.clock - intBetween(random, 0, 3_000) }));
  }

  engine.advanced.queryAggregates = engine.advanced.queryAggregates.map((aggregate) => {
    const base = QUERY_BASE_MS[aggregate.fingerprint] ?? 90;
    const engineFactor = aggregate.engine === DB_ENGINE.CORE_SQLSERVER ? 1.35 : aggregate.engine === DB_ENGINE.MOBILE_SQLITE ? 0.24 : 1;
    const penalty = flags.queryPerformanceRegression && aggregate.engine !== DB_ENGINE.MOBILE_SQLITE ? 1.7 : 1;
    const next = { ...aggregate, executions: aggregate.executions + intBetween(random, 1, 14) };
    const samples = [...Array.from({ length: 23 }, () => Math.max(1, Math.round(base * engineFactor * penalty * (0.7 + random() * 0.9))))];
    const updated = recompute(next, samples);
    return {
      ...updated,
      failures: updated.failures + (random() > 0.94 ? 1 : 0),
      timeouts: updated.timeouts + (flags.connectionPoolExhaustion && random() > 0.7 ? 1 : 0),
      lastSeenAt: engine.clock - intBetween(random, 2_000, 240_000),
    };
  });

  const contentionCount = flags.databaseBlocking || flags.connectionPoolExhaustion ? intBetween(random, 1, 2) : random() > 0.78 ? 1 : 0;
  for (let index = 0; index < contentionCount; index += 1) {
    pushContention(engine, createContentionEvent(engine, random, { at: engine.clock - intBetween(random, 0, 8_000) }));
  }
}