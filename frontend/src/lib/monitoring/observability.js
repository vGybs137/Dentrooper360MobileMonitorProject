import {
  API_ENDPOINT_REGISTRY,
  API_SOURCE,
  API_SOURCES,
  BACKUP_STATUS,
  BUFFER_LIMITS,
  COMPONENT,
  DB_ENGINE,
  DEVICE_MODELS,
  DEVICE_REPORTING,
  DEVICE_REPORTING_THRESHOLDS,
  EVENT_TYPE,
  HEALTH,
  LICENSE_ELIGIBILITY,
  LICENSE_FAILURE_REASON,
  LICENSE_PRODUCT,
  LICENSE_STATUS,
  LOG_SOURCE_REGISTRY,
  MIGRATION_STATUS,
  MOBILE_ERROR_TEMPLATES,
  MOBILE_PERF_METRIC,
  NETWORK_OUTCOME,
  NETWORK_TYPE,
  SEVERITY,
  endpointKey,
} from "./contracts.js";
import { API_ERROR_CODES, classifyHttpStatus, endpointLatency } from "./api-metrics.js";
import { fingerprintFor } from "./error-groups.js";
import { createRandom, hash01, hashString, intBetween, pick, pickWeighted } from "./random.js";

/**
 * Phase 2 observability state.
 *
 * One place owns the API requests, backend runtime, database instances, mobile
 * errors and performance samples, device telemetry, licensing evaluations and
 * structured logs. Everything is generated from the engine's clock and seed, so
 * the same snapshot feeds every dashboard and no module invents its own numbers.
 */

const ENDPOINT_WEIGHTS = API_ENDPOINT_REGISTRY.map((entry) => ({ key: endpointKey(entry.route, entry.method), weight: entry.weight }));
const SOURCE_WEIGHTS = [
  { key: API_SOURCE.MOBILE, weight: 54 },
  { key: API_SOURCE.WINDOWS_SERVICE, weight: 29 },
  { key: API_SOURCE.CLIENT, weight: 17 },
];
const DB_OPERATIONS = ["sync.batch.write", "appointments.read", "patients.read", "payments.write", "outbox.claim", "migration.apply"];
const DB_ERROR_CODES = ["DEADLOCK_VICTIM", "TIMEOUT", "FK_VIOLATION", "CONSTRAINT", "CONNECTION_RESET"];
const LOG_BY_SOURCE = Object.fromEntries(LOG_SOURCE_REGISTRY.map((entry) => [entry.key, entry]));

// ---------------------------------------------------------------------------
// Devices
// ---------------------------------------------------------------------------

export function deviceReporting(device, now) {
  if (!device.lastTelemetryAt) return DEVICE_REPORTING.NEVER;
  const age = now - device.lastTelemetryAt;
  if (age <= DEVICE_REPORTING_THRESHOLDS.reportingMs) return DEVICE_REPORTING.REPORTING;
  if (age <= DEVICE_REPORTING_THRESHOLDS.delayedMs) return DEVICE_REPORTING.DELAYED;
  return DEVICE_REPORTING.SILENT;
}

export function deviceState(device, now) {
  const reporting = deviceReporting(device, now);
  const syncAge = device.lastSyncAt ? now - device.lastSyncAt : null;
  const reasons = [];
  if (reporting === DEVICE_REPORTING.SILENT) reasons.push("No telemetry within the reporting window");
  else if (reporting === DEVICE_REPORTING.DELAYED) reasons.push("Telemetry is delayed");
  else if (reporting === DEVICE_REPORTING.NEVER) reasons.push("Device has never reported telemetry");
  if (device.locked) reasons.push("Device is locked after repeated pairing failures");
  if (syncAge === null) reasons.push("No successful synchronization recorded");
  else if (syncAge > 6 * 3_600_000) reasons.push("Synchronization is delayed");

  let state = HEALTH.HEALTHY;
  if (reporting === DEVICE_REPORTING.NEVER || reporting === DEVICE_REPORTING.SILENT) state = HEALTH.UNKNOWN;
  else if (device.locked) state = HEALTH.UNHEALTHY;
  else if (reporting === DEVICE_REPORTING.DELAYED || (syncAge !== null && syncAge > 6 * 3_600_000)) state = HEALTH.DEGRADED;
  if (device.locked && state !== HEALTH.UNHEALTHY) state = HEALTH.UNHEALTHY;
  return { state, reporting, syncDelayed: syncAge !== null && syncAge > 6 * 3_600_000, locked: Boolean(device.locked), reasons };
}

function enrichDevices(engine, now) {
  const customers = engine.customers;
  engine.devices = engine.devices.map((device, index) => {
    const seed = hashString(device.id);
    const model = DEVICE_MODELS[device.platform][index % DEVICE_MODELS[device.platform].length];
    const secondary = hash01(seed, 3) > 0.62 ? customers[(index + 3) % customers.length].id : null;
    const clinicIds = [...new Set([device.customerId, secondary].filter(Boolean))];
    const pairedAt = device.registeredAt ?? now - (index + 1) * 6 * 3_600_000;
    const stableRandom = () => hash01(seed, 5);
    const lastTelemetryAt = now - intBetween(stableRandom, 4_000, 900_000);
    const failedAttempts = Math.round(hash01(seed, 7) * 3);
    const locked = hash01(seed, 9) > 0.94;
    return {
      ...device,
      name: `${device.platform === "ios" ? "iPhone" : "Android"} · ${model}`,
      model,
      clinicIds,
      pairedAt,
      lastTelemetryAt,
      lastSyncAt: now - intBetween(stableRandom, 60_000, 8 * 3_600_000),
      failedAttempts,
      locked,
      lockedUntil: locked ? now + 45 * 60_000 : null,
      sessionCount: device.sessionValid ? 1 : 0,
      errorCount: Math.round(hash01(seed, 13) * 4),
      localDb: {
        initialized: hash01(seed, 15) > 0.03,
        sizeMb: 18 + Math.round(hash01(seed, 17) * 140),
        schemaVersion: "2026.11.1",
        migrationStatus: hash01(seed, 19) > 0.97 ? MIGRATION_STATUS.FAILED : hash01(seed, 21) > 0.9 ? MIGRATION_STATUS.PENDING : MIGRATION_STATUS.CURRENT,
        lastMigrationAt: now - (3 + Math.round(hash01(seed, 23) * 40)) * 86_400_000,
        queryP50Ms: 6 + Math.round(hash01(seed, 25) * 22),
        failures: Math.round(hash01(seed, 27) * 3),
        pendingChanges: Math.round(hash01(seed, 29) * 180),
      },
      network: {
        type: hash01(seed, 31) > 0.32 ? NETWORK_TYPE.WIFI : NETWORK_TYPE.CELLULAR,
        online: hash01(seed, 33) > 0.12,
        changes24h: Math.round(hash01(seed, 35) * 5),
      },
    };
  });
}

// ---------------------------------------------------------------------------
// Backend API
// ---------------------------------------------------------------------------

function createBackend(now, seed) {
  const version = "3.8.2";
  const startedAt = now - (4 + Math.round(hash01(seed, 41) * 20)) * 3_600_000;
  return {
    version,
    available: true,
    startedAt,
    uptimeMs: now - startedAt,
    lastTelemetryAt: now - 4_000,
    instances: [
      { id: "api_eu_01", name: "api-eu-01", region: "EU West", state: HEALTH.HEALTHY, version },
      { id: "api_us_01", name: "api-us-01", region: "US East", state: HEALTH.HEALTHY, version },
      { id: "api_us_02", name: "api-us-02", region: "US East", state: HEALTH.HEALTHY, version: "3.8.1" },
    ],
    runtime: {
      cpuPct: 34,
      memoryMb: 782,
      heapMb: 418,
      gcPauseMs: 7.4,
      threadPoolPct: 27,
      activeRequests: 44,
      uptimeMs: now - startedAt,
      version,
      restarts: [{ at: startedAt, reason: "Deployment 3.8.2" }],
    },
  };
}

function apiStatusFor(engine, random, endpoint) {
  const key = engine.scenarioKey;
  const serverBias = key === "http_500_spike" ? 0.2 : key === "backend_outage" ? 0.55 : key === "remote_db_connectivity_failure" ? 0.12 : key === "concurrent_component_failures" ? 0.09 : 0.014;
  const limitBias = key === "http_429_spike" ? 0.24 : 0.006;
  const timeoutBias = key === "api_latency_spike" ? 0.05 : key === "thread_pool_saturation" ? 0.06 : 0.004;
  const roll = random();

  if (roll < serverBias) {
    return { status: pick(random, [500, 500, 502, 503]), errorCode: pick(random, API_ERROR_CODES) };
  }
  if (roll < serverBias + limitBias) return { status: 429, errorCode: "RATE_LIMIT_EXCEEDED" };
  if (roll < serverBias + limitBias + timeoutBias) return { status: 504, errorCode: "DB_TIMEOUT" };
  const clientBias = endpoint.category === "identity" ? 0.06 : 0.03;
  if (roll < serverBias + limitBias + timeoutBias + clientBias) {
    const status = endpoint.category === "identity" ? pick(random, [401, 401, 403]) : pick(random, [400, 404, 409]);
    return { status, errorCode: status === 401 ? "TOKEN_EXPIRED" : status === 403 ? "FORBIDDEN" : "VALIDATION_FAILED" };
  }
  return { status: 200, errorCode: null };
}

function generateApiRequests(engine, random) {
  const key = engine.scenarioKey;
  const count =
    key === "api_volume_spike" ? intBetween(random, 12, 20) : key === "backend_outage" ? intBetween(random, 0, 1) : intBetween(random, 3, 7);

  for (let index = 0; index < count; index += 1) {
    const key0 = pickWeighted(random, ENDPOINT_WEIGHTS).key;
    const endpoint = API_ENDPOINT_REGISTRY.find((entry) => endpointKey(entry.route, entry.method) === key0);
    if (!endpoint) continue;
    const source = pickWeighted(random, SOURCE_WEIGHTS).key;
    const customer = pick(random, engine.customers);
    const instance = pick(random, engine.backend.instances);
    const { status, errorCode } = apiStatusFor(engine, random, endpoint);
    const latency = endpointLatency(endpoint, { seed: engine.seed, scenarioKey: key, at: engine.clock });
    const roll = random();
    const durationMs = Math.max(8, Math.round(roll > 0.99 ? latency.p99 : roll > 0.95 ? latency.p95 : latency.p50 * (0.7 + random() * 0.6)));
    const timestamp = engine.clock - intBetween(random, 0, 2_500);
    engine.apiSeq += 1;

    let correlationId = `cor_${(0x1000 + engine.apiSeq).toString(16)}`;
    if (source === API_SOURCE.WINDOWS_SERVICE && endpoint.route.startsWith("/api/v1/sync") && engine.syncExecutions.length > 0 && random() > 0.45) {
      correlationId = pick(random, engine.syncExecutions).correlationId;
    }

    const request = {
      id: `req_${(0xe000 + engine.apiSeq).toString(16)}`,
      correlationId,
      timestamp,
      route: endpoint.route,
      method: endpoint.method,
      status,
      outcome: classifyHttpStatus(status),
      durationMs,
      source,
      customerId: source === API_SOURCE.WINDOWS_SERVICE ? customer.id : random() > 0.35 ? customer.id : null,
      instanceId: instance.id,
      requestBytes: intBetween(random, 180, 4_200),
      responseBytes: intBetween(random, 640, 26_000),
      errorCode,
    };
    engine.apiRequests = [request, ...engine.apiRequests].slice(0, BUFFER_LIMITS.apiRequests);
    engine.endpointActivity[key0] = {
      lastRequestAt: timestamp,
      lastErrorAt: status >= 400 ? timestamp : engine.endpointActivity[key0]?.lastErrorAt ?? null,
    };

    if (status >= 500) {
      engine.pushEvent({
        component: COMPONENT.BACKEND_API,
        severity: status >= 503 ? SEVERITY.CRITICAL : SEVERITY.ERROR,
        eventType: EVENT_TYPE.API_ERROR,
        customerId: request.customerId,
        instanceId: instance.id,
        correlationId,
        timestamp,
        durationMs,
        errorCode,
        message: `${endpoint.method} ${endpoint.route} responded ${status}`,
        metadata: { status, route: endpoint.route, method: endpoint.method },
      });
    }
  }
}

function tickBackend(engine, random) {
  const backend = engine.backend;
  const key = engine.scenarioKey;
  const runtime = backend.runtime;

  if (key === "backend_outage") {
    backend.available = false;
    backend.lastTelemetryAt = engine.clock - 4 * 60_000;
    runtime.cpuPct = Math.max(2, runtime.cpuPct - 3);
    runtime.activeRequests = 0;
    runtime.threadPoolPct = Math.max(2, runtime.threadPoolPct - 4);
    for (const instance of backend.instances) instance.state = HEALTH.UNREACHABLE;
    backend.uptimeMs = 0;
    return;
  }

  backend.available = true;
  backend.lastTelemetryAt = key === "missing_telemetry" ? engine.clock - 40 * 60_000 : engine.clock - intBetween(random, 1_000, 6_000);
  runtime.uptimeMs = engine.clock - backend.startedAt;

  const targetCpu = key === "backend_memory_pressure" ? 72 : key === "thread_pool_saturation" ? 78 : key === "api_volume_spike" ? 64 : 34;
  const targetMemory = key === "backend_memory_pressure" ? 1_920 : 790;
  const targetHeap = key === "backend_memory_pressure" ? 1_460 : 420;
  const targetThread = key === "thread_pool_saturation" ? 98 : key === "api_latency_spike" ? 58 : 28;
  const targetActive = key === "thread_pool_saturation" ? 168 : key === "api_volume_spike" ? 122 : 44;

  runtime.cpuPct = Math.max(2, Math.min(99, Math.round(runtime.cpuPct + (targetCpu - runtime.cpuPct) * 0.4 + intBetween(random, -2, 2))));
  runtime.memoryMb = Math.max(220, Math.round(runtime.memoryMb + (targetMemory - runtime.memoryMb) * 0.25 + intBetween(random, -6, 6)));
  runtime.heapMb = Math.max(120, Math.round(runtime.heapMb + (targetHeap - runtime.heapMb) * 0.25 + intBetween(random, -4, 4)));
  runtime.threadPoolPct = Math.max(2, Math.min(100, Math.round(runtime.threadPoolPct + (targetThread - runtime.threadPoolPct) * 0.35 + intBetween(random, -1, 1))));
  runtime.activeRequests = Math.max(0, Math.round(runtime.activeRequests + (targetActive - runtime.activeRequests) * 0.3 + intBetween(random, -3, 3)));
  runtime.gcPauseMs = key === "backend_memory_pressure" ? 26 + intBetween(random, -2, 3) : 7.4 + hash01(engine.seed, engine.tickCount) * 2;

  for (const instance of backend.instances) {
    instance.state = key === "backend_memory_pressure" || key === "thread_pool_saturation" ? HEALTH.DEGRADED : HEALTH.HEALTHY;
  }
}

function restartBackend(engine, reason) {
  const now = engine.clock;
  engine.backend.startedAt = now;
  engine.backend.uptimeMs = 0;
  engine.backend.runtime.uptimeMs = 0;
  engine.backend.runtime.restarts = [{ at: now, reason }, ...engine.backend.runtime.restarts].slice(0, 12);
  engine.pushEvent({
    component: COMPONENT.BACKEND_API,
    severity: SEVERITY.WARNING,
    eventType: EVENT_TYPE.BACKEND_RESTART,
    timestamp: now,
    message: `Backend process restarted: ${reason}`,
  });
  pushLog(engine, {
    timestamp: now,
    source: "backend_api",
    severity: SEVERITY.WARNING,
    eventType: EVENT_TYPE.BACKEND_RESTART,
    message: `Backend process restarted: ${reason}`,
    metadata: { reason, version: engine.backend.version },
  });
}

// ---------------------------------------------------------------------------
// Databases
// ---------------------------------------------------------------------------

function createDbInstances(engine, now) {
  const remote = {
    id: "db_remote_01",
    engine: DB_ENGINE.REMOTE_SQLSERVER,
    name: "dentrooper-remote-01",
    customerId: null,
    serviceInstanceId: null,
    connected: true,
    lastCheckAt: now - 8_000,
    lastSuccessAt: now - 20_000,
    sizeGb: 42.6,
    latencyP95Ms: 142,
    failedOperations: 1,
    failedTransactions: 0,
    deadlocks: 0,
    longRunningQueries: 1,
    activeConnections: 84,
    poolUtilisationPct: 38,
    storageUsedPct: 61,
    migrationStatus: MIGRATION_STATUS.CURRENT,
    schemaVersion: "2026.11.3",
    backupStatus: BACKUP_STATUS.SUCCESS,
    outboxPending: 0,
  };

  const core = engine.customers.map((customer, index) => {
    const service = engine.services.find((item) => item.clinicIds.includes(customer.id)) ?? null;
    const seed = hashString(`${customer.id}:coredb`);
    return {
      id: `db_core_${customer.code.toLowerCase()}`,
      engine: DB_ENGINE.CORE_SQLSERVER,
      name: `${customer.code.toLowerCase()}-core`,
      customerId: customer.id,
      serviceInstanceId: service?.id ?? null,
      connected: service ? service.coreConnectivity !== false : false,
      lastCheckAt: now - 5_000 - Math.round(hash01(seed, 3) * 235_000),
      lastSuccessAt: engine.lastSyncAt[customer.id] ?? null,
      sizeGb: 6 + Math.round(hash01(seed, 5) * 22),
      latencyP95Ms: 118 + Math.round(hash01(seed, 7) * 180),
      failedOperations: Math.round(hash01(seed, 9) * 3),
      failedTransactions: Math.round(hash01(seed, 11) * 2),
      deadlocks: 0,
      longRunningQueries: Math.round(hash01(seed, 13) * 2),
      activeConnections: 0,
      poolUtilisationPct: 0,
      storageUsedPct: 0,
      migrationStatus: index % 5 === 0 ? MIGRATION_STATUS.PENDING : MIGRATION_STATUS.CURRENT,
      schemaVersion: "2026.10.1",
      backupStatus: BACKUP_STATUS.UNSUPPORTED,
      outboxPending: engine.queues.core.byClinic[customer.id]?.pending ?? 0,
    };
  });

  return [remote, ...core];
}

function tickDatabases(engine, random) {
  const key = engine.scenarioKey;
  const remote = engine.dbInstances.find((instance) => instance.engine === DB_ENGINE.REMOTE_SQLSERVER);
  const cores = engine.dbInstances.filter((instance) => instance.engine === DB_ENGINE.CORE_SQLSERVER);

  remote.connected = key === "remote_db_connectivity_failure" ? false : true;
  remote.lastCheckAt = engine.clock - intBetween(random, 4_000, 20_000);
  if (remote.connected) remote.lastSuccessAt = engine.clock - intBetween(random, 2_000, 15_000);
  remote.latencyP95Ms =
    key === "db_slow_queries" || key === "remote_db_connectivity_failure" ? 1_100 + intBetween(random, -120, 260) : 138 + intBetween(random, -18, 22);
  remote.activeConnections = remote.connected ? 74 + intBetween(random, -12, 26) : 0;
  remote.poolUtilisationPct = remote.connected ? 34 + intBetween(random, -8, 18) : 0;
  remote.failedOperations = key === "db_transaction_failures" ? intBetween(random, 8, 24) : remote.connected ? intBetween(random, 0, 3) : intBetween(random, 20, 60);
  remote.failedTransactions = key === "db_transaction_failures" ? intBetween(random, 14, 34) : remote.connected ? intBetween(random, 0, 2) : intBetween(random, 30, 70);
  remote.deadlocks = key === "db_deadlocks" ? intBetween(random, 5, 14) : intBetween(random, 0, 1);
  remote.longRunningQueries = key === "db_slow_queries" ? intBetween(random, 8, 16) : intBetween(random, 0, 2);
  remote.sizeGb = Math.round((remote.sizeGb + 0.004) * 100) / 100;
  remote.storageUsedPct = Math.min(96, remote.storageUsedPct + (random() > 0.7 ? 0.05 : 0));
  remote.migrationStatus = MIGRATION_STATUS.CURRENT;

  for (const instance of cores) {
    const service = engine.services.find((item) => item.id === instance.serviceInstanceId) ?? null;
    const coreDown = key === "core_db_connectivity_failure" || (service ? service.coreConnectivity === false : false);
    instance.connected = !coreDown;
    instance.lastCheckAt = engine.clock - intBetween(random, 10_000, 300_000);
    if (instance.connected) instance.lastSuccessAt = engine.clock - intBetween(random, 30_000, 600_000);
    instance.latencyP95Ms = coreDown ? 0 : 116 + intBetween(random, -14, 60);
    instance.failedOperations = coreDown ? intBetween(random, 6, 20) : intBetween(random, 0, 2);
    instance.failedTransactions = coreDown ? intBetween(random, 4, 16) : intBetween(random, 0, 1);
    instance.outboxPending = engine.queues.core.byClinic[instance.customerId]?.pending ?? instance.outboxPending;
    instance.lastSuccessAt = engine.lastSyncAt[instance.customerId] ?? instance.lastSuccessAt;
  }

  const sampleCount = intBetween(random, 2, 4);
  for (let index = 0; index < sampleCount; index += 1) {
    const instance = pick(random, engine.dbInstances);
    const failed = instance.connected ? random() > 0.975 : true;
    engine.dbSeq += 1;
    const sample = {
      id: `dbs_${(0xf000 + engine.dbSeq).toString(16)}`,
      instanceId: instance.id,
      engine: instance.engine,
      customerId: instance.customerId,
      operation: pick(random, DB_OPERATIONS),
      durationMs: failed ? intBetween(random, 2_400, 9_000) : Math.max(3, Math.round(instance.latencyP95Ms * (0.3 + random() * 0.9))),
      succeeded: !failed,
      errorCode: failed ? pick(random, DB_ERROR_CODES) : null,
      occurredAt: engine.clock - intBetween(random, 0, 3_000),
    };
    engine.dbSamples = [sample, ...engine.dbSamples].slice(0, BUFFER_LIMITS.databaseSamples);

    if (failed && random() > 0.6) {
      engine.pushEvent({
        component: instance.engine === DB_ENGINE.REMOTE_SQLSERVER ? COMPONENT.REMOTE_DATABASE : COMPONENT.WINDOWS_SERVICE,
        severity: SEVERITY.ERROR,
        eventType: sample.errorCode === "DEADLOCK_VICTIM" ? EVENT_TYPE.DB_DEADLOCK : EVENT_TYPE.DB_QUERY,
        customerId: instance.customerId,
        instanceId: instance.id,
        timestamp: sample.occurredAt,
        durationMs: sample.durationMs,
        errorCode: sample.errorCode,
        message: `Database operation failed: ${sample.operation}`,
        metadata: { operation: sample.operation, engine: instance.engine },
      });
    }
  }
}

// ---------------------------------------------------------------------------
// Mobile application
// ---------------------------------------------------------------------------

function generateMobileTelemetry(engine, random) {
  const key = engine.scenarioKey;
  const errorCount =
    key === "mobile_js_errors" ? intBetween(random, 4, 9) : key === "mobile_version_errors" ? intBetween(random, 3, 6) : key === "mobile_migration_failure" ? intBetween(random, 2, 5) : intBetween(random, 0, 3);

  for (let index = 0; index < errorCount; index += 1) {
    const device = pick(random, engine.devices);
    const template =
      key === "mobile_migration_failure"
        ? MOBILE_ERROR_TEMPLATES.find((entry) => entry.category === "local_database")
        : key === "mobile_network_timeouts"
          ? MOBILE_ERROR_TEMPLATES.find((entry) => entry.category === "network")
          : pickWeighted(random, MOBILE_ERROR_TEMPLATES.map((entry, position) => ({ key: entry, weight: position < 3 ? 3 : 1 }))).key;
    const version = key === "mobile_version_errors" || key === "mobile_outdated_versions" ? "2.2.4" : device.appVersion;
    engine.mobileSeq += 1;
    engine.mobileErrors = [
      {
        id: `merr_${(0x7000 + engine.mobileSeq).toString(16)}`,
        fingerprint: fingerprintFor(template.category, template.message),
        category: template.category,
        severity: template.severity,
        message: template.message,
        stack: template.category === "js_runtime" ? "at renderScreen (app/src/screens/index.tsx:142)\nat syncPush (app/src/sync/push.ts:88)" : null,
        platform: device.platform,
        appVersion: version,
        deviceId: device.id,
        customerId: device.customerId,
        occurredAt: engine.clock - intBetween(random, 0, 4_000),
        correlationId: `cor_${(0x2000 + engine.mobileSeq).toString(16)}`,
      },
      ...engine.mobileErrors,
    ].slice(0, BUFFER_LIMITS.mobileErrors);
  }

  const perfCount = intBetween(random, 2, 5);
  for (let index = 0; index < perfCount; index += 1) {
    const device = pick(random, engine.devices);
    const metric = pick(random, [
      MOBILE_PERF_METRIC.COLD_START,
      MOBILE_PERF_METRIC.WARM_START,
      MOBILE_PERF_METRIC.SCREEN_LOAD,
      MOBILE_PERF_METRIC.NAVIGATION,
      MOBILE_PERF_METRIC.API_REQUEST,
      MOBILE_PERF_METRIC.DB_QUERY,
      MOBILE_PERF_METRIC.SYNC,
    ]);
    const base = {
      [MOBILE_PERF_METRIC.COLD_START]: 1_420,
      [MOBILE_PERF_METRIC.WARM_START]: 620,
      [MOBILE_PERF_METRIC.SCREEN_LOAD]: 310,
      [MOBILE_PERF_METRIC.NAVIGATION]: 180,
      [MOBILE_PERF_METRIC.API_REQUEST]: 420,
      [MOBILE_PERF_METRIC.DB_QUERY]: 28,
      [MOBILE_PERF_METRIC.SYNC]: 2_400,
    }[metric];
    const slow = key === "mobile_slow_startup" && (metric === MOBILE_PERF_METRIC.COLD_START || metric === MOBILE_PERF_METRIC.WARM_START) ? 2.3 : 1;
    engine.mobileSeq += 1;
    engine.mobilePerf = [
      {
        id: `mperf_${(0x8000 + engine.mobileSeq).toString(16)}`,
        metric,
        durationMs: Math.round(base * slow * (0.7 + random() * 0.9)),
        platform: device.platform,
        appVersion: device.appVersion,
        deviceModel: device.model,
        deviceId: device.id,
        occurredAt: engine.clock - intBetween(random, 0, 5_000),
      },
      ...engine.mobilePerf,
    ].slice(0, BUFFER_LIMITS.mobilePerf);
  }

  const networkCount = intBetween(random, 1, 4);
  for (let index = 0; index < networkCount; index += 1) {
    const device = pick(random, engine.devices);
    const offline = !device.network.online;
    const timeout = key === "mobile_network_timeouts" ? random() < 0.35 : random() < 0.02;
    const failure = !offline && !timeout && random() < 0.03;
    engine.mobileSeq += 1;
    engine.networkSamples = [
      {
        id: `net_${(0x9000 + engine.mobileSeq).toString(16)}`,
        deviceId: device.id,
        customerId: device.customerId,
        networkType: offline ? NETWORK_TYPE.OFFLINE : device.network.type,
        outcome: offline || timeout ? NETWORK_OUTCOME.TIMEOUT : failure ? NETWORK_OUTCOME.FAILURE : NETWORK_OUTCOME.SUCCESS,
        durationMs: offline ? 0 : intBetween(random, 40, timeout ? 30_000 : 1_800),
        occurredAt: engine.clock - intBetween(random, 0, 6_000),
      },
      ...engine.networkSamples,
    ].slice(0, BUFFER_LIMITS.networkSamples);
  }
}

function tickDevices(engine, random) {
  const key = engine.scenarioKey;
  for (const device of engine.devices) {
    if (key === "device_lockout" && hash01(hashString(device.id), engine.tickCount % 5) > 0.72) {
      device.locked = true;
      device.lockedUntil = engine.clock + 45 * 60_000;
      device.failedAttempts = Math.max(device.failedAttempts, 5);
    }
    const silent = key === "missing_telemetry" || key === "stale_telemetry";
    device.lastTelemetryAt = silent ? engine.clock - 40 * 60_000 : engine.clock - intBetween(random, 2_000, 240_000);
    device.lastSeenAt = device.lastTelemetryAt;
    if (!silent && !device.locked) {
      device.lastSyncAt = engine.clock - intBetween(random, 20_000, 3 * 3_600_000);
      device.network = {
        type: hash01(hashString(device.id), engine.tickCount % 7) > 0.35 ? NETWORK_TYPE.WIFI : NETWORK_TYPE.CELLULAR,
        online: random() > 0.06,
        changes24h: device.network.changes24h + (random() > 0.94 ? 1 : 0),
      };
      device.localDb = {
        ...device.localDb,
        pendingChanges: Math.max(0, device.localDb.pendingChanges + intBetween(random, -12, 14)),
        queryP50Ms: Math.max(3, device.localDb.queryP50Ms + intBetween(random, -1, 1)),
        failures: key === "mobile_migration_failure" && hash01(hashString(device.id), 2) > 0.7 ? device.localDb.failures + 1 : device.localDb.failures,
        migrationStatus: key === "mobile_migration_failure" && hash01(hashString(device.id), 4) > 0.75 ? MIGRATION_STATUS.FAILED : device.localDb.migrationStatus,
      };
    }
    device.sessionCount = device.sessionValid && !device.locked ? 1 : 0;
  }
}

// ---------------------------------------------------------------------------
// Licensing
// ---------------------------------------------------------------------------

export function eligibilityFor(service) {
  if (!service) return LICENSE_ELIGIBILITY.UNKNOWN;
  if (service.licenseStatus === LICENSE_STATUS.INVALID) return LICENSE_ELIGIBILITY.INELIGIBLE;
  if (service.licenseStatus === LICENSE_STATUS.UNVERIFIED) return LICENSE_ELIGIBILITY.UNKNOWN;
  return LICENSE_ELIGIBILITY.ELIGIBLE;
}

function evaluateLicensing(engine, random) {
  const key = engine.scenarioKey;
  const count = key === "licensing_validation_failure" ? intBetween(random, 3, 6) : intBetween(random, 1, 2);

  for (let index = 0; index < count; index += 1) {
    const customer = pick(random, engine.customers);
    const service = engine.services.find((item) => item.clinicIds.includes(customer.id)) ?? null;
    const eligibility = key === "licensing_validation_failure" && random() > 0.35 ? LICENSE_ELIGIBILITY.INELIGIBLE : eligibilityFor(service);
    engine.licenseSeq += 1;
    const event = {
      id: `lic_${(0xa000 + engine.licenseSeq).toString(16)}`,
      customerId: customer.id,
      serviceInstanceId: service?.id ?? null,
      productId: LICENSE_PRODUCT.DENTROOPER_360,
      eligibility,
      failureReason:
        eligibility === LICENSE_ELIGIBILITY.INELIGIBLE
          ? service?.licenseFailureReason ?? pick(random, [LICENSE_FAILURE_REASON.EXPIRED, LICENSE_FAILURE_REASON.SIGNATURE_INVALID, LICENSE_FAILURE_REASON.CLINIC_NOT_COVERED])
          : null,
      licensedCustomerId: eligibility === LICENSE_ELIGIBILITY.ELIGIBLE ? customer.id : null,
      evaluatedAt: engine.clock - intBetween(random, 0, 5_000),
      source: "windows_service",
    };
    engine.licenseValidations = [event, ...engine.licenseValidations].slice(0, BUFFER_LIMITS.licenseValidations);

    if (eligibility === LICENSE_ELIGIBILITY.INELIGIBLE && random() > 0.55) {
      engine.pushEvent({
        component: COMPONENT.WINDOWS_SERVICE,
        severity: SEVERITY.WARNING,
        eventType: EVENT_TYPE.LICENSE_FAILURE,
        customerId: customer.id,
        instanceId: service?.id,
        timestamp: event.evaluatedAt,
        errorCode: event.failureReason,
        message: `License eligibility failed: ${event.failureReason}`,
        metadata: { productId: event.productId },
      });
    }
  }
}

// ---------------------------------------------------------------------------
// Structured logs
// ---------------------------------------------------------------------------

function pushLog(engine, entry) {
  const source = LOG_BY_SOURCE[entry.source] ?? LOG_BY_SOURCE.backend_api;
  engine.logSeq += 1;
  const log = {
    id: `log_${(0xb000 + engine.logSeq).toString(16)}`,
    timestamp: entry.timestamp ?? engine.clock,
    receivedAt: (entry.timestamp ?? engine.clock) + 320,
    source: source.key,
    category: source.category,
    component: source.component,
    severity: entry.severity ?? SEVERITY.INFORMATION,
    eventType: entry.eventType ?? "application.log",
    message: entry.message,
    customerId: entry.customerId ?? null,
    instanceId: entry.instanceId ?? null,
    deviceId: entry.deviceId ?? null,
    correlationId: entry.correlationId ?? null,
    requestId: entry.requestId ?? null,
    syncRunId: entry.syncRunId ?? null,
    errorCode: entry.errorCode ?? null,
    metadata: entry.metadata ?? null,
  };
  engine.logs = [log, ...engine.logs].slice(0, BUFFER_LIMITS.systemLogs);
  return log;
}

const LOG_SOURCE_BY_COMPONENT = {
  [COMPONENT.BACKEND_API]: "backend_api",
  [COMPONENT.AUTH_SERVICE]: "auth_service",
  [COMPONENT.SYNC_ENGINE]: "sync_engine",
  [COMPONENT.WINDOWS_SERVICE]: "windows_service",
  [COMPONENT.MOBILE_APP]: "mobile_app",
  [COMPONENT.REMOTE_DATABASE]: "remote_sqlserver",
};

function generateSystemLogs(engine, random) {
  // One log per new event keeps the log explorer and the event feed consistent.
  for (const event of engine.events.slice(0, 6)) {
    const source = LOG_SOURCE_BY_COMPONENT[event.component] ?? "backend_api";
    if (engine.logs.some((log) => log.eventType === event.eventType && log.correlationId === event.correlationId && log.message === event.message)) continue;
    pushLog(engine, {
      timestamp: event.timestamp,
      source,
      severity: event.severity,
      eventType: event.eventType,
      message: event.message,
      customerId: event.customerId,
      instanceId: event.instanceId,
      correlationId: event.correlationId,
      errorCode: event.errorCode,
      metadata: event.metadata ?? null,
    });
  }

  const count = intBetween(random, 1, 3);
  for (let index = 0; index < count; index += 1) {
    const device = pick(random, engine.devices);
    const customer = pick(random, engine.customers);
    const roll = random();
    const entry =
      roll > 0.8
        ? { source: "mobile_sqlite", severity: SEVERITY.WARNING, eventType: "database.local", message: "Local database checkpoint completed", deviceId: device.id, customerId: device.customerId }
        : roll > 0.6
          ? { source: "core_sqlserver", severity: SEVERITY.INFORMATION, eventType: "database.operation", message: "Outbox batch applied", customerId: customer.id }
          : roll > 0.4
            ? { source: "mobile_app", severity: SEVERITY.INFORMATION, eventType: "mobile.lifecycle", message: "Application resumed from background", deviceId: device.id, customerId: device.customerId }
            : roll > 0.2
              ? { source: "licensing", severity: SEVERITY.INFORMATION, eventType: EVENT_TYPE.LICENSE_VALIDATION, message: "License eligibility evaluated", customerId: customer.id }
              : { source: "backend_api", severity: SEVERITY.DEBUG, eventType: "application.log", message: "Request pipeline completed", customerId: customer.id };
    pushLog(engine, { ...entry, timestamp: engine.clock - intBetween(random, 0, 3_000), metadata: { region: customer.regionCode } });
  }
}

// ---------------------------------------------------------------------------
// Scenarios
// ---------------------------------------------------------------------------

export function applyObservabilityScenario(engine, key) {
  const now = engine.clock;

  if (key === "backend_process_restart") {
    restartBackend(engine, "Operator-initiated restart (simulated)");
  }
  if (key === "backend_outage") {
    engine.backend.available = false;
    for (const service of engine.services) service.apiConnectivity = false;
  }
  if (key === "remote_db_connectivity_failure") {
    const remote = engine.dbInstances.find((instance) => instance.engine === DB_ENGINE.REMOTE_SQLSERVER);
    if (remote) remote.connected = false;
    for (const service of engine.services) service.coreConnectivity = false;
    for (const customer of engine.customers) engine.lastSyncAt[customer.id] = now - 32 * 60_000;
  }
  if (key === "core_db_connectivity_failure" || key === "concurrent_component_failures") {
    for (const service of engine.services) {
      if (key === "core_db_connectivity_failure" || ["cust_meridian", "cust_kaizen"].includes(service.customerId)) service.coreConnectivity = false;
    }
    for (const customer of engine.customers) {
      if (key === "core_db_connectivity_failure" || ["cust_meridian", "cust_kaizen"].includes(customer.id)) {
        engine.lastSyncAt[customer.id] = now - 40 * 60_000;
      }
    }
  }
  if (key === "licensing_validation_failure") {
    for (const service of engine.services.slice(0, 3)) {
      service.licenseStatus = LICENSE_STATUS.INVALID;
      service.licenseFailureReason = LICENSE_FAILURE_REASON.SIGNATURE_INVALID;
    }
  }
  if (key === "missing_telemetry") {
    engine.backend.lastTelemetryAt = now - 45 * 60_000;
    for (const instance of engine.dbInstances) instance.lastCheckAt = now - 45 * 60_000;
    for (const device of engine.devices) device.lastTelemetryAt = now - 45 * 60_000;
  }
  if (key === "device_lockout") {
    engine.devices.slice(0, 4).forEach((device) => {
      device.locked = true;
      device.lockedUntil = now + 45 * 60_000;
      device.failedAttempts = 5;
    });
  }
  if (key === "backend_memory_pressure") {
    engine.backend.runtime.memoryMb = 1_920;
    engine.backend.runtime.heapMb = 1_460;
    engine.backend.runtime.gcPauseMs = 27;
  }
  if (key === "thread_pool_saturation") {
    engine.backend.runtime.threadPoolPct = 98;
    engine.backend.runtime.activeRequests = 172;
  }
}

// ---------------------------------------------------------------------------
// Lifecycle
// ---------------------------------------------------------------------------

export function initObservability(engine, now) {
  engine.apiSeq = 0;
  engine.dbSeq = 0;
  engine.mobileSeq = 0;
  engine.licenseSeq = 0;
  engine.logSeq = 0;
  engine.apiRequests = [];
  engine.endpointActivity = {};
  engine.dbSamples = [];
  engine.mobileErrors = [];
  engine.mobilePerf = [];
  engine.networkSamples = [];
  engine.licenseValidations = [];
  engine.logs = [];
  enrichDevices(engine, now);
  engine.backend = createBackend(now, engine.seed);
  engine.dbInstances = createDbInstances(engine, now);
}

export function tickObservability(engine, random) {
  tickBackend(engine, random);
  generateApiRequests(engine, random);
  tickDatabases(engine, random);
  generateMobileTelemetry(engine, random);
  tickDevices(engine, random);
  evaluateLicensing(engine, random);
  generateSystemLogs(engine, random);
}

export function backfillObservability(engine, now) {
  const random = createRandom((engine.seed ^ 0x7f4a7c15) >>> 0);

  // API request samples across the last four hours.
  for (let index = 0; index < 260; index += 1) {
    const key0 = pickWeighted(random, ENDPOINT_WEIGHTS).key;
    const endpoint = API_ENDPOINT_REGISTRY.find((entry) => endpointKey(entry.route, entry.method) === key0);
    const source = pickWeighted(random, SOURCE_WEIGHTS).key;
    const customer = pick(random, engine.customers);
    const { status, errorCode } = apiStatusFor(engine, random, endpoint);
    const latency = endpointLatency(endpoint, { seed: engine.seed, scenarioKey: null, at: now - index * 55_000 });
    engine.apiSeq += 1;
    engine.apiRequests.push({
      id: `req_${(0xe000 + engine.apiSeq).toString(16)}`,
      correlationId: `cor_${(0x1000 + engine.apiSeq).toString(16)}`,
      timestamp: now - index * 55_000 - intBetween(random, 0, 20_000),
      route: endpoint.route,
      method: endpoint.method,
      status,
      outcome: classifyHttpStatus(status),
      durationMs: Math.max(8, Math.round(latency.p50 * (0.7 + random() * 0.9))),
      source,
      customerId: source === API_SOURCE.WINDOWS_SERVICE ? customer.id : random() > 0.4 ? customer.id : null,
      instanceId: pick(random, engine.backend.instances).id,
      requestBytes: intBetween(random, 180, 4_200),
      responseBytes: intBetween(random, 640, 26_000),
      errorCode,
    });
  }

  for (let index = 0; index < 90; index += 1) {
    const instance = pick(random, engine.dbInstances);
    const failed = random() > 0.94;
    engine.dbSeq += 1;
    engine.dbSamples.push({
      id: `dbs_${(0xf000 + engine.dbSeq).toString(16)}`,
      instanceId: instance.id,
      engine: instance.engine,
      customerId: instance.customerId,
      operation: pick(random, DB_OPERATIONS),
      durationMs: failed ? intBetween(random, 2_400, 9_000) : Math.max(3, Math.round(instance.latencyP95Ms * (0.3 + random() * 0.9))),
      succeeded: !failed,
      errorCode: failed ? pick(random, DB_ERROR_CODES) : null,
      occurredAt: now - index * 120_000 - intBetween(random, 0, 40_000),
    });
  }

  for (let index = 0; index < 80; index += 1) {
    const device = pick(random, engine.devices);
    const template = pick(random, MOBILE_ERROR_TEMPLATES);
    engine.mobileSeq += 1;
    engine.mobileErrors.push({
      id: `merr_${(0x7000 + engine.mobileSeq).toString(16)}`,
      fingerprint: fingerprintFor(template.category, template.message),
      category: template.category,
      severity: template.severity,
      message: template.message,
      stack: template.category === "js_runtime" ? "at renderScreen (app/src/screens/index.tsx:142)\nat syncPush (app/src/sync/push.ts:88)" : null,
      platform: device.platform,
      appVersion: device.appVersion,
      deviceId: device.id,
      customerId: device.customerId,
      occurredAt: now - index * 260_000 - intBetween(random, 0, 60_000),
      correlationId: `cor_${(0x2000 + engine.mobileSeq).toString(16)}`,
    });
  }

  for (let index = 0; index < 140; index += 1) {
    const device = pick(random, engine.devices);
    const metric = pick(random, Object.values(MOBILE_PERF_METRIC));
    const base = {
      [MOBILE_PERF_METRIC.COLD_START]: 1_420,
      [MOBILE_PERF_METRIC.WARM_START]: 620,
      [MOBILE_PERF_METRIC.SCREEN_LOAD]: 310,
      [MOBILE_PERF_METRIC.NAVIGATION]: 180,
      [MOBILE_PERF_METRIC.API_REQUEST]: 420,
      [MOBILE_PERF_METRIC.DB_QUERY]: 28,
      [MOBILE_PERF_METRIC.SYNC]: 2_400,
    }[metric];
    engine.mobileSeq += 1;
    engine.mobilePerf.push({
      id: `mperf_${(0x8000 + engine.mobileSeq).toString(16)}`,
      metric,
      durationMs: Math.round(base * (0.7 + random() * 0.9)),
      platform: device.platform,
      appVersion: device.appVersion,
      deviceModel: device.model,
      deviceId: device.id,
      occurredAt: now - index * 150_000 - intBetween(random, 0, 30_000),
    });
  }

  for (let index = 0; index < 120; index += 1) {
    const device = pick(random, engine.devices);
    const offline = !device.network.online;
    const roll = random();
    engine.mobileSeq += 1;
    engine.networkSamples.push({
      id: `net_${(0x9000 + engine.mobileSeq).toString(16)}`,
      deviceId: device.id,
      customerId: device.customerId,
      networkType: offline ? NETWORK_TYPE.OFFLINE : device.network.type,
      outcome: offline ? NETWORK_OUTCOME.TIMEOUT : roll > 0.96 ? NETWORK_OUTCOME.TIMEOUT : roll > 0.9 ? NETWORK_OUTCOME.FAILURE : NETWORK_OUTCOME.SUCCESS,
      durationMs: offline ? 0 : intBetween(random, 40, 1_800),
      occurredAt: now - index * 180_000 - intBetween(random, 0, 40_000),
    });
  }

  for (let index = 0; index < 70; index += 1) {
    const customer = pick(random, engine.customers);
    const service = engine.services.find((item) => item.clinicIds.includes(customer.id)) ?? null;
    engine.licenseSeq += 1;
    const eligibility = eligibilityFor(service);
    engine.licenseValidations.push({
      id: `lic_${(0xa000 + engine.licenseSeq).toString(16)}`,
      customerId: customer.id,
      serviceInstanceId: service?.id ?? null,
      productId: LICENSE_PRODUCT.DENTROOPER_360,
      eligibility,
      failureReason: eligibility === LICENSE_ELIGIBILITY.INELIGIBLE ? service?.licenseFailureReason ?? LICENSE_FAILURE_REASON.EXPIRED : null,
      licensedCustomerId: eligibility === LICENSE_ELIGIBILITY.ELIGIBLE ? customer.id : null,
      evaluatedAt: now - index * 210_000 - intBetween(random, 0, 60_000),
      source: "windows_service",
    });
  }

  // Structured log history across the last day.
  for (let index = 0; index < 420; index += 1) {
    const customer = pick(random, engine.customers);
    const device = pick(random, engine.devices);
    const roll = random();
    const source =
      roll > 0.86 ? "mobile_sqlite" : roll > 0.72 ? "core_sqlserver" : roll > 0.58 ? "mobile_app" : roll > 0.44 ? "licensing" : roll > 0.3 ? "sync_engine" : roll > 0.16 ? "windows_service" : roll > 0.08 ? "auth_service" : "backend_api";
    const severity = roll > 0.9 ? SEVERITY.WARNING : roll > 0.84 ? SEVERITY.ERROR : roll > 0.4 ? SEVERITY.INFORMATION : SEVERITY.DEBUG;
    pushLog(engine, {
      timestamp: now - index * 205_000 - intBetween(random, 0, 60_000),
      source,
      severity,
      eventType: source === "mobile_sqlite" ? "database.local" : source === "core_sqlserver" ? "database.operation" : "application.log",
      message:
        source === "mobile_sqlite"
          ? "Local database checkpoint completed"
          : source === "core_sqlserver"
            ? "Outbox batch applied"
            : source === "mobile_app"
              ? "Application resumed from background"
              : source === "licensing"
                ? "License eligibility evaluated"
                : source === "sync_engine"
                  ? "Synchronization run completed"
                  : source === "windows_service"
                    ? "Heartbeat published"
                    : source === "auth_service"
                      ? "Session token refreshed"
                      : "Request pipeline completed",
      customerId: customer.id,
      deviceId: source === "mobile_sqlite" || source === "mobile_app" ? device.id : null,
      metadata: { region: customer.regionCode },
    });
  }

  engine.apiRequests.sort((a, b) => b.timestamp - a.timestamp);
  engine.dbSamples.sort((a, b) => b.occurredAt - a.occurredAt);
  engine.mobileErrors.sort((a, b) => b.occurredAt - a.occurredAt);
  engine.mobilePerf.sort((a, b) => b.occurredAt - a.occurredAt);
  engine.networkSamples.sort((a, b) => b.occurredAt - a.occurredAt);
  engine.licenseValidations.sort((a, b) => b.evaluatedAt - a.evaluatedAt);
  engine.logs.sort((a, b) => b.timestamp - a.timestamp);
}

export function observabilitySnapshot(engine) {
  return {
    apiRequests: engine.apiRequests,
    endpointActivity: engine.endpointActivity,
    backend: engine.backend,
    dbInstances: engine.dbInstances,
    dbSamples: engine.dbSamples,
    mobileErrors: engine.mobileErrors,
    mobilePerf: engine.mobilePerf,
    networkSamples: engine.networkSamples,
    licenseValidations: engine.licenseValidations,
    logs: engine.logs,
  };
}

export const API_SOURCE_LIST = API_SOURCES;