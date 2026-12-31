import { buildCatalog, distribute, servicesForClinic } from "./catalog.js";
import { classifyService, computeHealth, serviceReason } from "./health.js";
import { toAuditRecord } from "./auth-events.js";
import {
  AUTH_FAILURE_REASON,
  COMPONENT,
  CORE_OUTBOX_STATUS,
  EVENT_SCHEMA_VERSION,
  EVENT_TYPE,
  HEALTH,
  INCIDENT_STATUS,
  LICENSE_FAILURE_REASON,
  LICENSE_STATUS,
  OUTBOX_KIND,
  OUTBOX_OPERATION,
  OUTBOX_OPERATIONS,
  REMOTE_OUTBOX_STATUS,
  SEVERITY,
  SYNC_DIRECTION,
  SYNC_ENTITY_REGISTRY,
  SYNC_STATUS,
} from "./contracts.js";
import { createRandom, hash01, hashString, intBetween, pick, pickWeighted } from "./random.js";
import {
  applyObservabilityScenario,
  backfillObservability,
  initObservability,
  observabilitySnapshot,
  tickObservability,
} from "./observability.js";
import { advancedSnapshot, applyAdvancedScenario, initAdvanced, tickAdvanced } from "./advanced/state.js";

/**
 * Simulation engine.
 *
 * Owns the entire simulated estate: clinics, devices, Windows services, both
 * synchronization outboxes, the authentication audit buffer, synchronization
 * executions, incidents and the bounded event stream. It is a plain class with
 * no React or DOM dependency, so it is fully testable in Node and can be
 * swapped for a production telemetry client behind the same provider contract.
 *
 * Cross-module consistency is the point: one scenario changes service state,
 * which changes queue drain, which changes clinic freshness, which changes the
 * incidents and the event stream. Every surface reads the same snapshot.
 */
export const EVENT_BUFFER_LIMIT = 300;
export const AUTH_BUFFER_LIMIT = 600;
export const SYNC_BUFFER_LIMIT = 300;
export const OUTBOX_ROW_LIMIT = 160;
export const QUEUE_HISTORY_LIMIT = 240;
export const INCIDENT_LIMIT = 40;

const SOURCE_BY_COMPONENT = {
  [COMPONENT.BACKEND_API]: "dentrooper-api",
  [COMPONENT.REMOTE_DATABASE]: "sql-server-agent",
  [COMPONENT.SYNC_ENGINE]: "sync-engine",
  [COMPONENT.WINDOWS_SERVICE]: "windows-service",
  [COMPONENT.AUTH_SERVICE]: "identity-service",
  [COMPONENT.OUTBOX_QUEUE]: "outbox-worker",
  [COMPONENT.MOBILE_APP]: "mobile-app",
};

const API_ROUTES = ["GET /api/v1/appointments/summary", "POST /api/v1/patients/lookup", "GET /api/v1/clinics/settings", "PUT /api/v1/sync/batch"];

const IP_PREFIXES = ["198.51.100", "203.0.113"];

const ENTITY_WEIGHTS = SYNC_ENTITY_REGISTRY.map((entry) => ({ key: entry.key, weight: entry.weight }));
const OPERATION_WEIGHTS = [
  { key: OUTBOX_OPERATION.CREATE, weight: 3 },
  { key: OUTBOX_OPERATION.UPDATE, weight: 5 },
  { key: OUTBOX_OPERATION.DELETE, weight: 1 },
];

/** Message templates. `scenario` marks the templates a scenario amplifies. */
const EVENT_TEMPLATES = [
  {
    weight: 26,
    component: COMPONENT.BACKEND_API,
    severity: SEVERITY.INFORMATION,
    eventType: EVENT_TYPE.API_REQUEST,
    build: (random, context) => ({
      message: `${pick(random, API_ROUTES)} completed`,
      durationMs: intBetween(random, 38, 240),
      metadata: { route: pick(random, API_ROUTES), statusCode: 200, region: context.regionCode },
    }),
  },
  {
    weight: 4,
    component: COMPONENT.BACKEND_API,
    severity: SEVERITY.WARNING,
    eventType: EVENT_TYPE.API_REQUEST,
    build: (random, context) => ({
      message: "Response latency above P95 budget",
      durationMs: intBetween(random, 620, 1400),
      errorCode: "LATENCY_BUDGET",
      metadata: { route: pick(random, API_ROUTES), thresholdMs: 500, region: context.regionCode },
    }),
  },
  {
    weight: 2,
    scenario: "api_outage",
    component: COMPONENT.BACKEND_API,
    severity: SEVERITY.ERROR,
    eventType: EVENT_TYPE.API_ERROR,
    build: (random, context) => ({
      message: `Request failed with status ${pick(random, [500, 502, 503])}`,
      durationMs: intBetween(random, 900, 4200),
      errorCode: "UPSTREAM_5XX",
      metadata: { route: pick(random, API_ROUTES), region: context.regionCode },
    }),
  },
  {
    weight: 3,
    component: COMPONENT.REMOTE_DATABASE,
    severity: SEVERITY.WARNING,
    eventType: EVENT_TYPE.DB_QUERY,
    build: (random) => ({ message: "Query exceeded the 500 ms budget", durationMs: intBetween(random, 520, 980), errorCode: "DB_SLOW" }),
  },
  {
    weight: 1,
    scenario: "database_unreachable",
    component: COMPONENT.REMOTE_DATABASE,
    severity: SEVERITY.ERROR,
    eventType: EVENT_TYPE.DB_QUERY,
    build: (random) => ({ message: "Query timeout on aggregation", durationMs: intBetween(random, 1500, 3200), errorCode: "DB_TIMEOUT" }),
  },
  {
    weight: 18,
    component: COMPONENT.SYNC_ENGINE,
    severity: SEVERITY.INFORMATION,
    eventType: EVENT_TYPE.SYNC_RUN,
    build: (random) => ({
      message: "Synchronization execution completed",
      durationMs: intBetween(random, 400, 2400),
      metadata: { records: intBetween(random, 40, 620) },
    }),
  },
  {
    weight: 2,
    scenario: "sync_backlog",
    component: COMPONENT.SYNC_ENGINE,
    severity: SEVERITY.ERROR,
    eventType: EVENT_TYPE.SYNC_FAILURE,
    build: (random) => ({
      message: "Sync batch rejected by remote database",
      durationMs: intBetween(random, 2000, 5200),
      errorCode: "SYNC_REJECTED",
      metadata: { batchRecords: intBetween(random, 80, 460) },
    }),
  },
  {
    weight: 10,
    component: COMPONENT.WINDOWS_SERVICE,
    severity: SEVERITY.DEBUG,
    eventType: EVENT_TYPE.SERVICE_HEARTBEAT,
    build: (random) => ({ message: "Heartbeat received", durationMs: intBetween(random, 8, 60) }),
  },
  {
    weight: 1,
    scenario: "service_fleet_failure",
    component: COMPONENT.WINDOWS_SERVICE,
    severity: SEVERITY.ERROR,
    eventType: EVENT_TYPE.SERVICE_UNAVAILABLE,
    build: () => ({ message: "Service stopped heartbeating", errorCode: "HEARTBEAT_MISSED" }),
  },
  {
    weight: 1,
    scenario: "license_failure",
    component: COMPONENT.WINDOWS_SERVICE,
    severity: SEVERITY.ERROR,
    eventType: EVENT_TYPE.LICENSE_FAILURE,
    build: (random) => ({
      message: "License validation failed — synchronization paused",
      errorCode: "LICENSE_INVALID",
      metadata: { reason: pick(random, Object.values(LICENSE_FAILURE_REASON)) },
    }),
  },
  {
    weight: 1,
    component: COMPONENT.WINDOWS_SERVICE,
    severity: SEVERITY.INFORMATION,
    eventType: EVENT_TYPE.SERVICE_RESTART,
    build: (random) => ({ message: "Service restarted", metadata: { restartCount: intBetween(random, 1, 4) } }),
  },
  {
    weight: 2,
    scenario: "sync_backlog",
    component: COMPONENT.OUTBOX_QUEUE,
    severity: SEVERITY.WARNING,
    eventType: EVENT_TYPE.OUTBOX_BACKLOG,
    build: (random) => ({ message: "Outbox backlog above warning threshold", metadata: { pending: intBetween(random, 800, 2600) } }),
  },
  {
    weight: 1,
    scenario: "stuck_batch",
    component: COMPONENT.OUTBOX_QUEUE,
    severity: SEVERITY.ERROR,
    eventType: EVENT_TYPE.OUTBOX_STUCK,
    build: (random) => ({ message: "Batch in processing beyond its expected duration", errorCode: "BATCH_STUCK", metadata: { ageMinutes: intBetween(random, 30, 90) } }),
  },
  {
    weight: 2,
    scenario: "auth_attack",
    component: COMPONENT.AUTH_SERVICE,
    severity: SEVERITY.WARNING,
    eventType: EVENT_TYPE.AUTH_EVENT,
    build: () => ({ message: "Refresh token rejected", errorCode: "AUTH_REFRESH_FAILED" }),
  },
  {
    weight: 2,
    scenario: "token_reuse",
    component: COMPONENT.AUTH_SERVICE,
    severity: SEVERITY.CRITICAL,
    eventType: EVENT_TYPE.AUTH_EVENT,
    build: () => ({ message: "Refresh token reuse detected for a device session", errorCode: "TOKEN_REUSE" }),
  },
  {
    weight: 3,
    component: COMPONENT.AUTH_SERVICE,
    severity: SEVERITY.INFORMATION,
    eventType: EVENT_TYPE.AUTH_EVENT,
    build: () => ({ message: "MFA challenge issued" }),
  },
];

/** Base weights per audit event type; scenarios amplify specific entries. */
const AUTH_WEIGHTS = {
  LoginSucceeded: 40,
  Logout: 14,
  RefreshSucceeded: 18,
  ClinicSwitchSucceeded: 6,
  CustomerVerifySucceeded: 4,
  PairFirstClinic: 1,
  PairAdditionalClinic: 1.2,
  ClinicRemoved: 0.5,
  LoginFailed: 5,
  RefreshFailed: 2,
  CustomerVerifyFailed: 1,
  ClinicSwitchFailed: 1,
  MobileSyncDenied: 1,
  CoreSyncDenied: 0.6,
  AccountLocked: 0.2,
  PairFailed: 0.3,
  ClinicUnpairFailed: 0.3,
  RegistrationRecoverySucceeded: 0.3,
  RegistrationRecoveryFailed: 0.2,
  RefreshReuseDetected: 0.05,
  RegistrationRecoveryReuseDetected: 0.02,
};

const AUTH_SCENARIO_AMPLIFIERS = {
  auth_attack: { LoginFailed: 18, RefreshFailed: 5, AccountLocked: 3, MobileSyncDenied: 2 },
  token_reuse: { RefreshReuseDetected: 140, RefreshFailed: 4 },
  account_lockout: { AccountLocked: 28, LoginFailed: 8 },
  license_failure: { CoreSyncDenied: 9, MobileSyncDenied: 5 },
  multi_clinic_issue: { LoginFailed: 3, RefreshFailed: 2 },
  stale_telemetry: { RefreshFailed: 2 },
};

const SYNC_FAILURE_CODES = ["SYNC_TIMEOUT", "DB_UNREACHABLE", "SYNC_REJECTED", "CORE_ACK_MISSING", "LICENSE_INVALID"];
const OUTBOX_ERROR_CODES = ["CONFLICT_VERSION", "FK_VIOLATION", "PAYLOAD_REJECTED", "DEADLOCK"];

export class SimulationEngine {
  constructor({ seed = 20260101, now = Date.now(), tickMs = 2500, minutesPerTick = 1 } = {}) {
    this.seed = seed;
    this.baseTickMs = tickMs;
    this.tickMs = tickMs;
    this.minutesPerTick = minutesPerTick;
    this.listeners = new Set();
    this.timer = null;
    this.version = 0;
    this.reset({ now });
  }

  // ---------------------------------------------------------------- lifecycle

  reset({ now = Date.now() } = {}) {
    const catalog = buildCatalog(this.seed);
    this.clock = now;
    this.lastTickAt = now;
    this.tickCount = 0;
    this.paused = false;
    this.scenarioKey = null;
    this.scenarioStartedAt = null;
    this.eventSeq = 0;
    this.authSeq = 0;
    this.syncSeq = 0;
    this.outboxSeq = 0;
    this.coreSeq = 0;
    this.incidentSeq = 2040;

    this.accounts = catalog.accounts;
    this.customers = catalog.customers.map((customer) => ({ ...customer, lastSeenAt: now - 15_000 }));
    this.devices = catalog.devices.map((device, index) => ({
      ...device,
      registeredAt: now - (index + 1) * 3_600_000 * 6,
      lastSeenAt: now - (index % 17) * 90_000,
    }));
    this.services = catalog.services.map((service) => ({
      ...service,
      state: HEALTH.HEALTHY,
      lastHeartbeatAt: now - 12_000,
      heartbeatLagMs: 12_000,
      installedAt: now - (40 + Math.round(hash01(this.seed, hashString(service.id)) * 300)) * 86_400_000,
      uptimeMs: 3 * 86_400_000 + Math.round(hash01(this.seed, hashString(`${service.id}:up`)) * 20 * 86_400_000),
      heartbeatHistory: [],
    }));

    this.lastSyncAt = Object.fromEntries(
      this.customers.map((customer) => [customer.id, now - (3 + Math.round(hash01(this.seed, hashString(`${customer.id}:sync`)) * 22)) * 60_000]),
    );

    this.queues = this.createQueues(now);
    this.queueHistory = [];
    this.events = [];
    this.authEvents = [];
    this.syncExecutions = [];
    this.remoteOutbox = [];
    this.coreOutbox = [];
    this.incidents = [];

    initObservability(this, now);
    initAdvanced(this, now);
    this.backfill({ now });
    this.refreshServiceStates();
    this.detectIncidents();
    this.emit();
  }

  createQueues(now) {
    const queues = { [OUTBOX_KIND.REMOTE]: { byClinic: {} }, [OUTBOX_KIND.CORE]: { byClinic: {} } };
    for (const customer of this.customers) {
      const remoteSeed = hash01(this.seed, hashString(`${customer.id}:remote`));
      const coreSeed = hash01(this.seed, hashString(`${customer.id}:core`));
      const remotePending = 40 + Math.round(remoteSeed * 260);
      const corePending = 12 + Math.round(coreSeed * 120);
      queues[OUTBOX_KIND.REMOTE].byClinic[customer.id] = {
        pending: remotePending,
        processing: 2 + Math.round(remoteSeed * 10),
        completed: 380 + Math.round(remoteSeed * 900),
        conflict: Math.round(remoteSeed * 3),
        error: Math.round(remoteSeed * 2),
        oldestPendingAt: remotePending > 0 ? now - Math.round(remoteSeed * 26) * 60_000 : null,
        byEntity: distribute(this.seed, `${customer.id}:remote:entity`, remotePending, ENTITY_WEIGHTS),
        byOperation: distribute(this.seed, `${customer.id}:remote:op`, remotePending, OPERATION_WEIGHTS),
      };
      queues[OUTBOX_KIND.CORE].byClinic[customer.id] = {
        pending: corePending,
        processing: 1 + Math.round(coreSeed * 6),
        completed: 220 + Math.round(coreSeed * 640),
        oldestPendingAt: corePending > 0 ? now - Math.round(coreSeed * 18) * 60_000 : null,
        byEntity: distribute(this.seed, `${customer.id}:core:entity`, corePending, ENTITY_WEIGHTS),
        byOperation: distribute(this.seed, `${customer.id}:core:op`, corePending, OPERATION_WEIGHTS),
      };
    }
    return queues;
  }

  start() {
    if (this.timer) return;
    this.timer = setInterval(() => this.tick(), this.tickMs);
  }

  stop() {
    if (!this.timer) return;
    clearInterval(this.timer);
    this.timer = null;
  }

  setSpeed(multiplier) {
    this.tickMs = Math.max(500, Math.round(this.baseTickMs / Math.max(0.25, multiplier)));
    if (this.timer) {
      this.stop();
      this.start();
    }
  }

  pause() {
    this.paused = true;
    this.emit();
  }

  resume() {
    this.paused = false;
    this.lastTickAt = Date.now();
    this.emit();
  }

  triggerScenario(key) {
    if (!key || key === "normal") {
      this.clearScenario();
      return;
    }
    this.scenarioKey = key;
    this.scenarioStartedAt = this.clock;
    this.applyScenarioState();
    this.refreshServiceStates();
    this.detectIncidents();
    this.emit();
  }

  clearScenario() {
    this.scenarioKey = null;
    this.scenarioStartedAt = null;
    applyAdvancedScenario(this, null);
    for (const service of this.services) {
      service.state = HEALTH.HEALTHY;
      service.lastHeartbeatAt = this.clock - 10_000;
      service.heartbeatLagMs = 10_000;
      service.licenseStatus = service.licenseStatus === LICENSE_STATUS.INVALID ? LICENSE_STATUS.VALID : service.licenseStatus;
      service.licenseFailureReason = null;
      service.coreConnectivity = true;
      service.apiConnectivity = true;
      service.resources = { cpu: 14, memory: 38, diskFreeGb: 120 };
      service.reason = "Heartbeat received";
    }
    for (const customer of this.customers) {
      this.lastSyncAt[customer.id] = this.clock - 2 * 60_000;
    }
    for (const execution of this.syncExecutions) {
      if (execution.status === SYNC_STATUS.RUNNING && execution.stuck) {
        execution.status = SYNC_STATUS.SUCCESS;
        execution.completedAt = this.clock;
        execution.durationMs = this.clock - execution.startedAt;
        execution.stuck = false;
      }
    }
    this.refreshServiceStates();
    this.detectIncidents();
    this.emit();
  }

  subscribe(listener) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  getSnapshot() {
    return this.snapshot;
  }

  // ------------------------------------------------------------------- ticks

  tick() {
    if (this.paused) return;
    this.clock += this.minutesPerTick * 60_000;
    this.lastTickAt = Date.now();
    this.tickCount += 1;

    const random = createRandom((this.seed ^ Math.imul(this.tickCount, 2654435761)) >>> 0);
    this.syncServices(random);
    this.advanceQueues(random);
    this.completeRunningExecutions();
    this.generateEvents(random);
    this.generateAuthEvents(random);
    this.generateSyncExecutions(random);
    this.generateOutboxRows(random);
    tickObservability(this, random);
    tickAdvanced(this, random);
    this.pushQueueHistory(this.clock);
    this.detectIncidents();
    this.emit();
  }

  /** Bounded backlog history so the trend chart reflects real queue movement. */
  pushQueueHistory(t) {
    const remote = this.customers.map((customer) => this.queues[OUTBOX_KIND.REMOTE].byClinic[customer.id].pending);
    const core = this.customers.map((customer) => this.queues[OUTBOX_KIND.CORE].byClinic[customer.id].pending);
    this.queueHistory = [...this.queueHistory.slice(-(QUEUE_HISTORY_LIMIT - 1)), { t, remote, core }];
  }

  emit() {
    this.version += 1;
    this.snapshot = {
      version: this.version,
      seed: this.seed,
      clock: this.clock,
      paused: this.paused,
      scenarioKey: this.scenarioKey,
      scenarioStartedAt: this.scenarioStartedAt,
      lastTickAt: this.lastTickAt,
      tickMs: this.tickMs,
      minutesPerTick: this.minutesPerTick,
      simulated: true,
      customers: this.customers,
      devices: this.devices,
      services: this.services,
      events: this.events,
      authEvents: this.authEvents,
      syncExecutions: this.syncExecutions,
      remoteOutbox: this.remoteOutbox,
      coreOutbox: this.coreOutbox,
      queues: this.queues,
      queueHistory: this.queueHistory,
      outbox: this.legacyOutbox(),
      lastSyncAt: this.lastSyncAt,
      incidents: this.incidents,
      ...observabilitySnapshot(this),
      ...advancedSnapshot(this),
    };
    for (const listener of this.listeners) listener();
  }

  /** Compatibility projection used by the Phase 0 overview counters. */
  legacyOutbox() {
    return this.customers.map((customer) => {
      const remote = this.queues[OUTBOX_KIND.REMOTE].byClinic[customer.id];
      const core = this.queues[OUTBOX_KIND.CORE].byClinic[customer.id];
      const pending = remote.pending + core.pending;
      return {
        id: `obx_${customer.code.toLowerCase()}`,
        customerId: customer.id,
        timestamp: this.clock,
        pending,
        inFlight: remote.processing + core.processing,
        failed: remote.error,
        oldestPendingMinutes: remote.oldestPendingAt ? Math.round((this.clock - remote.oldestPendingAt) / 60_000) : 0,
      };
    });
  }

  totalPending() {
    let total = 0;
    for (const clinic of Object.values(this.queues[OUTBOX_KIND.REMOTE].byClinic)) total += clinic.pending;
    for (const clinic of Object.values(this.queues[OUTBOX_KIND.CORE].byClinic)) total += clinic.pending;
    return total;
  }

  devicesFor(customerId) {
    return this.devices.filter((device) => device.customerId === customerId);
  }

  accountsFor(customerId) {
    return this.accounts.filter((account) => account.customerId === customerId);
  }

  serviceFor(customerId) {
    return servicesForClinic(this.services, customerId)[0] ?? null;
  }

  // --------------------------------------------------------------- scenarios

  /** Applies the state part of a scenario. Idempotent, so it can run every tick. */
  applyScenarioState() {
    const key = this.scenarioKey;
    if (!key) return;
    applyObservabilityScenario(this, key);
    applyAdvancedScenario(this, key);
    const setOffline = (service, minutes) => {
      service.lastHeartbeatAt = this.clock - minutes * 60_000;
      service.heartbeatLagMs = minutes * 60_000;
      service.reason = `No heartbeat for ${minutes} minutes`;
    };

    if (key === "service_fleet_failure") {
      for (const service of this.services) {
        if (["cust_meridian", "cust_blueharbor", "cust_kaizen"].includes(service.customerId)) {
          setOffline(service, 12);
          for (const clinicId of service.clinicIds) this.lastSyncAt[clinicId] = this.clock - 42 * 60_000;
        }
      }
    }

    if (key === "stale_telemetry") {
      for (const service of this.services) {
        setOffline(service, 26);
      }
      for (const customer of this.customers) this.lastSyncAt[customer.id] = this.clock - 55 * 60_000;
    }

    if (key === "database_unreachable") {
      for (const service of this.services) service.coreConnectivity = false;
      for (const customer of this.customers) this.lastSyncAt[customer.id] = this.clock - 26 * 60_000;
    }

    if (key === "api_outage") {
      for (const service of this.services) service.apiConnectivity = false;
    }

    if (key === "license_failure") {
      for (const service of this.services) {
        if (service.customerId === "cust_meridian") {
          service.licenseStatus = LICENSE_STATUS.INVALID;
          service.licenseFailureReason = LICENSE_FAILURE_REASON.EXPIRED;
          for (const clinicId of service.clinicIds) this.lastSyncAt[clinicId] = this.clock - 34 * 60_000;
        }
      }
    }

    if (key === "delayed_sync") {
      this.lastSyncAt.cust_riverbend = this.clock - 24 * 60_000;
    }

    if (key === "multi_clinic_issue") {
      const meridianService = this.services.find((service) => service.customerId === "cust_meridian");
      const kaizenService = this.services.find((service) => service.customerId === "cust_kaizen");
      const sunridgeService = this.services.find((service) => service.customerId === "cust_sunridge");
      if (meridianService) setOffline(meridianService, 9);
      if (kaizenService) {
        kaizenService.licenseStatus = LICENSE_STATUS.INVALID;
        kaizenService.licenseFailureReason = LICENSE_FAILURE_REASON.CLINIC_NOT_COVERED;
      }
      if (sunridgeService) sunridgeService.apiConnectivity = false;
      this.lastSyncAt.cust_meridian = this.clock - 38 * 60_000;
      this.lastSyncAt.cust_blueharbor = this.clock - 31 * 60_000;
      this.lastSyncAt.cust_kaizen = this.clock - 27 * 60_000;
    }

    if (key === "stuck_batch" && !this.syncExecutions.some((execution) => execution.stuck)) {
      const customer = this.customers.find((item) => item.id === "cust_northgate") ?? this.customers[0];
      const service = this.serviceFor(customer.id);
      this.syncSeq += 1;
      this.syncExecutions = [
        this.buildExecution({
          customer,
          service,
          startedAt: this.clock - 62 * 60_000,
          status: SYNC_STATUS.RUNNING,
          stuck: true,
          random: createRandom((this.seed ^ 0x2f6b) >>> 0),
        }),
        ...this.syncExecutions,
      ].slice(0, SYNC_BUFFER_LIMIT);
      const clinicQueue = this.queues[OUTBOX_KIND.REMOTE].byClinic[customer.id];
      clinicQueue.processing += 24;
      clinicQueue.pending += 24;
      clinicQueue.oldestPendingAt = this.clock - 62 * 60_000;
      if (!this.remoteOutbox.some((row) => row.id === "robx_stuck_batch")) {
        this.remoteOutbox = [
          {
            id: "robx_stuck_batch",
            customerId: customer.id,
            entityType: "appointments",
            entityId: "ent_stuck_01",
            operation: "update",
            status: REMOTE_OUTBOX_STATUS.PROCESSING,
            batchId: "bat_stuck_01",
            createdAt: this.clock - 62 * 60_000,
            processedAt: null,
            errorCode: null,
            errorMessage: null,
          },
          ...this.remoteOutbox,
        ].slice(0, OUTBOX_ROW_LIMIT);
      }
    }
  }

  syncServices(random) {
    this.applyScenarioState();
    for (const service of this.services) {
      const scenarioAffected =
        (this.scenarioKey === "service_fleet_failure" && service.reason?.startsWith("No heartbeat")) ||
        this.scenarioKey === "stale_telemetry" ||
        (this.scenarioKey === "multi_clinic_issue" && service.customerId === "cust_meridian");

      if (!scenarioAffected) {
        const roll = random();
        if (roll > 0.995) {
          service.lastHeartbeatAt = this.clock - intBetween(random, 150_000, 280_000);
          service.reason = "Heartbeat delayed";
        } else {
          service.lastHeartbeatAt = this.clock - intBetween(random, 2_000, 20_000);
        }
        service.resources = {
          cpu: Math.max(3, Math.min(96, service.resources.cpu + intBetween(random, -4, 4))),
          memory: Math.max(12, Math.min(95, service.resources.memory + intBetween(random, -2, 2))),
          diskFreeGb: Math.max(2, Math.min(400, service.resources.diskFreeGb + intBetween(random, -1, 1))),
        };
      }

      service.heartbeatLagMs = service.lastHeartbeatAt ? this.clock - service.lastHeartbeatAt : null;
      service.uptimeMs += this.minutesPerTick * 60_000;
      service.currentActivity =
        service.state === HEALTH.UNREACHABLE ? "Not reporting" : pick(random, ["Idle", "Core push", "Core pull", "Mobile pull", "Core acknowledgement"]);
      service.heartbeatHistory = [...service.heartbeatHistory.slice(-59), { t: this.clock, lagMs: Math.max(0, service.heartbeatLagMs ?? 0) }];
    }

    for (const customer of this.customers) {
      customer.lastSeenAt = this.clock - intBetween(random, 5_000, 45_000);
    }

    this.refreshServiceStates();
    for (const service of this.services) {
      const clinicSyncs = service.clinicIds.map((clinicId) => this.lastSyncAt[clinicId]).filter(Boolean);
      service.lastSyncAt = clinicSyncs.length > 0 ? Math.max(...clinicSyncs) : null;
    }
  }

  refreshServiceStates() {
    for (const service of this.services) {
      service.state = classifyService(service, this.clock);
      service.reason = serviceReason(service, this.clock);
    }
  }

  advanceQueues(random) {
    const key = this.scenarioKey;
    const draining = key !== "service_fleet_failure" && key !== "stale_telemetry" && key !== "database_unreachable" && key !== "license_failure";

    for (const customer of this.customers) {
      const remote = this.queues[OUTBOX_KIND.REMOTE].byClinic[customer.id];
      const core = this.queues[OUTBOX_KIND.CORE].byClinic[customer.id];
      const service = this.serviceFor(customer.id);
      const offline = !service || service.state === HEALTH.UNREACHABLE || service.state === HEALTH.UNKNOWN;
      const licensed = !service || service.licenseStatus !== LICENSE_STATUS.INVALID;
      const coreDown = !service || service.coreConnectivity === false;

      const inflow =
        key === "sync_backlog"
          ? intBetween(random, 60, 170)
          : key === "database_unreachable"
            ? intBetween(random, 40, 110)
            : key === "stuck_batch"
              ? intBetween(random, 20, 60)
              : offline || !licensed
                ? intBetween(random, 15, 45)
                : intBetween(random, 4, 26);

      const drain = offline || !licensed || !draining ? 0 : intBetween(random, 12, 40);
      remote.pending = Math.max(0, remote.pending + inflow - drain);
      remote.processing = Math.max(0, Math.min(40, remote.processing + intBetween(random, -2, 2)));
      if (draining && !offline) remote.completed += Math.max(0, drain + intBetween(random, 20, 70));
      if (random() > 0.94) remote.conflict += 1;
      if (random() > 0.965) remote.error += 1;

      const coreInflow = coreDown ? intBetween(random, 10, 40) : intBetween(random, 1, 10);
      const coreDrain = coreDown || !draining ? 0 : intBetween(random, 5, 22);
      core.pending = Math.max(0, core.pending + coreInflow - coreDrain);
      core.processing = Math.max(0, Math.min(24, core.processing + intBetween(random, -1, 1)));
      if (draining && !coreDown) core.completed += Math.max(0, coreDrain + intBetween(random, 10, 40));

      for (const queue of [remote, core]) {
        if (queue.pending > 0) {
          if (!queue.oldestPendingAt) queue.oldestPendingAt = this.clock;
        } else {
          queue.oldestPendingAt = null;
        }
        queue.byEntity = distribute(this.seed ^ this.tickCount, `${customer.id}:${queue === remote ? "r" : "c"}:entity`, queue.pending, ENTITY_WEIGHTS);
        queue.byOperation = distribute(this.seed ^ this.tickCount, `${customer.id}:${queue === remote ? "r" : "c"}:op`, queue.pending, OPERATION_WEIGHTS);
      }

      if (key === "stuck_batch" && customer.id === "cust_northgate") {
        remote.processing = Math.max(remote.processing, 24);
        remote.oldestPendingAt = this.clock - 62 * 60_000;
      }
    }
  }

  // -------------------------------------------------------------- generation

  buildExecution({ customer, service, startedAt, status, random, stuck = false }) {
    this.syncSeq += 1;
    const direction = pickWeighted(random, [
      { key: SYNC_DIRECTION.CORE_PUSH, weight: 26 },
      { key: SYNC_DIRECTION.CORE_PULL, weight: 22 },
      { key: SYNC_DIRECTION.MOBILE_PUSH, weight: 30 },
      { key: SYNC_DIRECTION.MOBILE_PULL, weight: 28 },
      { key: SYNC_DIRECTION.CORE_ACK, weight: 18 },
    ]).key;
    const entityCount = intBetween(random, 2, 5);
    const entityResults = Array.from({ length: entityCount }).map(() => {
      const entity = pickWeighted(random, ENTITY_WEIGHTS).key;
      const created = intBetween(random, 0, 40);
      const updated = intBetween(random, 0, 70);
      const deleted = intBetween(random, 0, 6);
      const failed = status === SYNC_STATUS.SUCCESS ? 0 : intBetween(random, 0, status === SYNC_STATUS.PARTIAL ? 8 : 24);
      return { entityType: entity, created, updated, deleted, failed, status: failed > 0 ? SYNC_STATUS.PARTIAL : SYNC_STATUS.SUCCESS };
    });
    const createdCount = entityResults.reduce((sum, item) => sum + item.created, 0);
    const updatedCount = entityResults.reduce((sum, item) => sum + item.updated, 0);
    const deletedCount = entityResults.reduce((sum, item) => sum + item.deleted, 0);
    const failedCount = entityResults.reduce((sum, item) => sum + item.failed, 0);
    const durationMs = status === SYNC_STATUS.RUNNING ? null : intBetween(random, 320, status === SYNC_STATUS.FAILED ? 5_400 : 2_600);
    const completedAt = durationMs === null ? null : startedAt + durationMs;
    const batchCount = intBetween(random, 1, 3);

    return {
      id: `syn_${(0x3300 + this.syncSeq).toString(16)}`,
      syncRunId: `run_${customer.code}-${(0x3300 + this.syncSeq).toString(16)}`,
      batchIds: Array.from({ length: batchCount }).map((_, index) => `bat_${(0x9000 + this.syncSeq * 3 + index).toString(16)}`),
      customerId: customer.id,
      tenantCode: customer.code,
      serviceInstanceId: service?.id ?? null,
      direction,
      startedAt,
      completedAt,
      durationMs,
      status,
      recordCount: createdCount + updatedCount + deletedCount + failedCount,
      createdCount,
      updatedCount,
      deletedCount,
      failedCount,
      conflictCount: failedCount > 0 ? intBetween(random, 0, failedCount) : 0,
      retryCount: status === SYNC_STATUS.FAILED ? intBetween(random, 1, 3) : 0,
      errorCode: status === SYNC_STATUS.FAILED ? pick(random, SYNC_FAILURE_CODES) : failedCount > 0 ? "CONFLICT_VERSION" : null,
      errorMessage:
        status === SYNC_STATUS.FAILED
          ? pick(random, ["Batch rejected by the remote database", "Core acknowledgement not received", "Synchronization timed out"])
          : failedCount > 0
            ? "Some records were rejected and will be retried"
            : null,
      entityResults,
      correlationId: `cor_${(0x1000 + this.syncSeq).toString(16)}`,
      expectedMs: intBetween(random, 400, 3_200),
      stuck,
    };
  }

  generateSyncExecutions(random) {
    const key = this.scenarioKey;
    const failureRate =
      key === "repeated_sync_failure"
        ? 0.62
        : key === "database_unreachable"
          ? 0.5
          : key === "sync_backlog"
            ? 0.3
            : key === "partial_sync_failure"
              ? 0.18
              : key === "service_fleet_failure"
                ? 0.34
                : key === "license_failure"
                  ? 0.28
                  : 0.05;
    const partialRate = key === "partial_sync_failure" ? 0.55 : key === "stuck_batch" ? 0.12 : 0.04;

    const count = intBetween(random, 1, 3);
    for (let index = 0; index < count; index += 1) {
      const customer = pick(random, this.customers);
      const service = this.serviceFor(customer.id);
      const blocked = !service || service.state === HEALTH.UNREACHABLE || service.licenseStatus === LICENSE_STATUS.INVALID;
      const failed = blocked || random() < failureRate;
      const partial = !failed && random() < partialRate;
      const status = failed ? SYNC_STATUS.FAILED : partial ? SYNC_STATUS.PARTIAL : SYNC_STATUS.SUCCESS;
      const startedAt = this.clock - intBetween(random, 10_000, 260_000);
      const execution = this.buildExecution({ customer, service, startedAt, status, random });
      if (status === SYNC_STATUS.SUCCESS || (status === SYNC_STATUS.PARTIAL && random() > 0.5)) {
        this.lastSyncAt[customer.id] = Math.max(this.lastSyncAt[customer.id] ?? 0, execution.completedAt ?? this.clock);
      }
      this.syncExecutions = [execution, ...this.syncExecutions].slice(0, SYNC_BUFFER_LIMIT);
      this.pushSyncEvent(customer, service, execution);
    }

    const running = this.syncExecutions.filter((execution) => execution.status === SYNC_STATUS.RUNNING);
    if (running.length < 3 && random() > 0.45) {
      const customer = pick(random, this.customers);
      const service = this.serviceFor(customer.id);
      const execution = this.buildExecution({ customer, service, startedAt: this.clock - intBetween(random, 1_000, 30_000), status: SYNC_STATUS.RUNNING, random });
      this.syncExecutions = [execution, ...this.syncExecutions].slice(0, SYNC_BUFFER_LIMIT);
    }
  }

  /** Events for one run share its correlation ID, so a failure reads as one chain. */
  pushSyncEvent(customer, service, execution) {
    this.pushEvent({
      component: COMPONENT.SYNC_ENGINE,
      severity: SEVERITY.INFORMATION,
      eventType: EVENT_TYPE.SYNC_RUN,
      customerId: customer.id,
      instanceId: service?.id,
      correlationId: execution.correlationId,
      timestamp: execution.completedAt ?? this.clock,
      durationMs: execution.durationMs,
      message: `Synchronization ${execution.status}: ${execution.recordCount} records`,
      metadata: { records: execution.recordCount, direction: execution.direction, failed: execution.failedCount },
    });
    if (execution.status === SYNC_STATUS.FAILED || execution.status === SYNC_STATUS.PARTIAL) {
      this.pushEvent({
        component: COMPONENT.SYNC_ENGINE,
        severity: execution.status === SYNC_STATUS.FAILED ? SEVERITY.ERROR : SEVERITY.WARNING,
        eventType: EVENT_TYPE.SYNC_FAILURE,
        customerId: customer.id,
        instanceId: service?.id,
        correlationId: execution.correlationId,
        timestamp: execution.completedAt ?? this.clock,
        errorCode: execution.errorCode,
        message: execution.errorMessage ?? "Synchronization completed with rejected records",
        metadata: { batchId: (execution.batchIds ?? [])[0] ?? null, failed: execution.failedCount },
      });
    }
  }

  completeRunningExecutions() {
    this.syncExecutions = this.syncExecutions.map((execution) => {
      if (execution.status !== SYNC_STATUS.RUNNING || execution.stuck) return execution;
      const elapsed = this.clock - execution.startedAt;
      if (elapsed < (execution.expectedMs ?? 1_500)) return execution;
      const failed = hash01(this.seed, Math.floor(execution.startedAt / 1000)) > 0.92;
      return {
        ...execution,
        status: failed ? SYNC_STATUS.FAILED : SYNC_STATUS.SUCCESS,
        completedAt: this.clock,
        durationMs: elapsed,
        errorCode: failed ? "SYNC_TIMEOUT" : null,
        errorMessage: failed ? "Synchronization timed out" : null,
      };
    });
  }

  generateOutboxRows(random) {
    const remoteCount = intBetween(random, 1, 3);
    for (let index = 0; index < remoteCount; index += 1) {
      const customer = pick(random, this.customers);
      const queue = this.queues[OUTBOX_KIND.REMOTE].byClinic[customer.id];
      const roll = random();
      const status =
        roll > 0.82 ? REMOTE_OUTBOX_STATUS.COMPLETED : roll > 0.6 ? REMOTE_OUTBOX_STATUS.PROCESSING : roll > 0.12 ? REMOTE_OUTBOX_STATUS.PENDING : roll > 0.06 ? REMOTE_OUTBOX_STATUS.CONFLICT : REMOTE_OUTBOX_STATUS.ERROR;
      this.outboxSeq += 1;
      this.remoteOutbox = [
        {
          id: `robx_${(0x5000 + this.outboxSeq).toString(16)}`,
          customerId: customer.id,
          entityType: pickWeighted(random, ENTITY_WEIGHTS).key,
          entityId: `ent_${(0xa000 + this.outboxSeq * 7).toString(16)}`,
          operation: pickWeighted(random, OPERATION_WEIGHTS).key,
          status,
          batchId: `bat_${(0x9000 + this.outboxSeq).toString(16)}`,
          createdAt: this.clock - intBetween(random, 30_000, 4_800_000),
          processedAt: status === REMOTE_OUTBOX_STATUS.COMPLETED ? this.clock - intBetween(random, 0, 600_000) : null,
          errorCode: status === REMOTE_OUTBOX_STATUS.ERROR ? pick(random, OUTBOX_ERROR_CODES) : status === REMOTE_OUTBOX_STATUS.CONFLICT ? "CONFLICT_VERSION" : null,
          errorMessage: status === REMOTE_OUTBOX_STATUS.ERROR ? "Record rejected by the remote database" : null,
        },
        ...this.remoteOutbox,
      ].slice(0, OUTBOX_ROW_LIMIT);
      void queue;
    }

    const coreCount = intBetween(random, 1, 2);
    for (let index = 0; index < coreCount; index += 1) {
      const customer = pick(random, this.customers);
      const roll = random();
      const status = roll > 0.7 ? CORE_OUTBOX_STATUS.COMPLETED : roll > 0.35 ? CORE_OUTBOX_STATUS.PROCESSING : CORE_OUTBOX_STATUS.PENDING;
      this.coreSeq += 1;
      this.coreOutbox = [
        {
          outboxId: `cobx_${(0x6000 + this.coreSeq).toString(16)}`,
          customerId: customer.id,
          tableName: pickWeighted(random, ENTITY_WEIGHTS).key,
          operation: pickWeighted(random, OPERATION_WEIGHTS).key,
          coreId: `core_${(0xb000 + this.coreSeq * 5).toString(16)}`,
          mobileId: `mob_${(0xc000 + this.coreSeq * 5).toString(16)}`,
          status,
          batchId: `bat_${(0x9000 + this.coreSeq).toString(16)}`,
          createdAt: this.clock - intBetween(random, 20_000, 2_400_000),
          claimedAt: status === CORE_OUTBOX_STATUS.PENDING ? null : this.clock - intBetween(random, 0, 120_000),
          completedAt: status === CORE_OUTBOX_STATUS.COMPLETED ? this.clock - intBetween(random, 0, 300_000) : null,
          errorMessage: null,
        },
        ...this.coreOutbox,
      ].slice(0, OUTBOX_ROW_LIMIT);
    }
  }

  generateEvents(random) {
    const count = intBetween(random, 2, 5);
    for (let index = 0; index < count; index += 1) {
      const template = pickWeighted(random, EVENT_TEMPLATES, (entry) =>
        this.scenarioKey && entry.scenario === this.scenarioKey ? (entry.weight ?? 1) * 7 : entry.weight ?? 1,
      );
      const customer = pick(random, this.customers);
      const service = this.serviceFor(customer.id);
      const detail = template.build(random, { regionCode: customer.regionCode, customer, service });

      this.pushEvent({
        component: template.component,
        severity: template.severity,
        eventType: template.eventType,
        customerId: template.component === COMPONENT.WINDOWS_SERVICE ? customer.id : random() > 0.3 ? customer.id : null,
        instanceId: template.component === COMPONENT.WINDOWS_SERVICE ? service?.id : undefined,
        timestamp: this.clock - intBetween(random, 0, 1_500),
        ...detail,
      });
    }
  }

  generateAuthEvents(random) {
    const count = intBetween(random, 1, 4);
    const amplifiers = AUTH_SCENARIO_AMPLIFIERS[this.scenarioKey] ?? {};
    const weighted = Object.entries(AUTH_WEIGHTS).map(([type, weight]) => ({ type, weight: weight * (amplifiers[type] ?? 1) }));

    for (let index = 0; index < count; index += 1) {
      const customer = pick(random, this.customers);
      const eventType = pickWeighted(random, weighted).type;
      this.pushAuth({ customer, eventType, random, occurredAt: this.clock - intBetween(random, 0, 4_000) });
    }
  }

  pushAuth({ customer, eventType, random, occurredAt }) {
    this.authSeq += 1;
    const accounts = this.accountsFor(customer.id);
    const devices = this.devicesFor(customer.id);
    const account = accounts.length > 0 ? pick(random, accounts) : null;
    const device = devices.length > 0 ? pick(random, devices) : null;
    const failure = /Failed|Reuse|Locked|Denied/.test(eventType);
    const reasonByType = {
      LoginFailed: [AUTH_FAILURE_REASON.INVALID_CREDENTIALS, AUTH_FAILURE_REASON.MFA_FAILED, AUTH_FAILURE_REASON.ACCOUNT_LOCKED],
      RefreshFailed: [AUTH_FAILURE_REASON.EXPIRED_TOKEN, AUTH_FAILURE_REASON.TOKEN_REUSE],
      RefreshReuseDetected: [AUTH_FAILURE_REASON.TOKEN_REUSE],
      PairFailed: [AUTH_FAILURE_REASON.DEVICE_NOT_REGISTERED, AUTH_FAILURE_REASON.NETWORK_REJECTED],
      ClinicSwitchFailed: [AUTH_FAILURE_REASON.CLINIC_NOT_ENTITLED],
      ClinicUnpairFailed: [AUTH_FAILURE_REASON.NETWORK_REJECTED],
      AccountLocked: [AUTH_FAILURE_REASON.ACCOUNT_LOCKED],
      MobileSyncDenied: [AUTH_FAILURE_REASON.SYNC_SCOPE_DENIED, AUTH_FAILURE_REASON.DEVICE_REVOKED],
      CoreSyncDenied: [AUTH_FAILURE_REASON.SYNC_SCOPE_DENIED, AUTH_FAILURE_REASON.LICENSE_INVALID],
      CustomerVerifyFailed: [AUTH_FAILURE_REASON.INVALID_CREDENTIALS],
      RegistrationRecoveryFailed: [AUTH_FAILURE_REASON.RECOVERY_WINDOW_EXPIRED],
      RegistrationRecoveryReuseDetected: [AUTH_FAILURE_REASON.RECOVERY_ALREADY_USED],
    };
    const isClinicChange = ["ClinicSwitchSucceeded", "ClinicSwitchFailed", "PairAdditionalClinic", "ClinicRemoved"].includes(eventType);
    const targetClinic = isClinicChange ? pick(random, this.customers) : null;

    const metadataJson = {
      platform: device?.platform ?? "ios",
      appVersion: device?.appVersion ?? "2.4.0",
      mfaRequired: eventType.startsWith("Login") ? random() > 0.6 : undefined,
      tenantCode: customer.code,
      latencyMs: intBetween(random, 24, 480),
    };
    if (eventType === "RefreshReuseDetected") metadataJson.tokenFamily = `tf_${(0x400 + this.authSeq).toString(16)}`;
    if (eventType === "AccountLocked") metadataJson.failedAttempts = intBetween(random, 5, 12);
    if (isClinicChange) metadataJson.clinicCount = intBetween(random, 2, 4);

    const record = toAuditRecord({
      id: `aud_${(0xd000 + this.authSeq).toString(16)}`,
      eventType,
      occurredAt,
      providerId: account?.providerId ?? null,
      accountId: account?.id ?? null,
      customerId: customer.id,
      fromCustomerId: isClinicChange ? customer.id : null,
      toCustomerId: targetClinic?.id ?? null,
      deviceId: device?.id ?? null,
      sessionId: device?.sessionId ?? null,
      succeeded: !failure,
      failureReason: failure ? pick(random, reasonByType[eventType] ?? [AUTH_FAILURE_REASON.INVALID_CREDENTIALS]) : null,
      ipAddress: `${pick(random, IP_PREFIXES)}.${intBetween(random, 2, 250)}`,
      metadataJson: Object.fromEntries(Object.entries(metadataJson).filter(([, value]) => value !== undefined)),
    });

    this.authEvents = [record, ...this.authEvents].slice(0, AUTH_BUFFER_LIMIT);
    if (failure && record.derived.risk === "high") {
      this.pushEvent({
        component: COMPONENT.AUTH_SERVICE,
        severity: SEVERITY.CRITICAL,
        eventType: EVENT_TYPE.AUTH_EVENT,
        customerId: customer.id,
        timestamp: occurredAt,
        errorCode: record.failureReason,
        message: `${record.derived.label} for ${device?.id ?? "unknown device"}`,
      });
    }
    return record;
  }

  pushEvent(partial) {
    this.eventSeq += 1;
    const timestamp = partial.timestamp ?? this.clock;
    const event = {
      id: `evt_${(0x9f00 + this.eventSeq).toString(16)}`,
      schemaVersion: EVENT_SCHEMA_VERSION,
      timestamp,
      receivedAt: timestamp + 420,
      source: SOURCE_BY_COMPONENT[partial.component] ?? "monitoring-agent",
      component: partial.component,
      instanceId: partial.instanceId,
      customerId: partial.customerId ?? null,
      severity: partial.severity,
      eventType: partial.eventType,
      correlationId: partial.correlationId ?? `cor_${(0x1000 + this.eventSeq).toString(16)}`,
      durationMs: partial.durationMs,
      errorCode: partial.errorCode,
      incidentId: partial.incidentId,
      metadata: partial.metadata,
      message: partial.message,
    };
    this.events = [event, ...this.events].slice(0, EVENT_BUFFER_LIMIT);
    return event;
  }

  detectIncidents() {
    const health = computeHealth({
      now: this.clock,
      seed: this.seed,
      scenarioKey: this.scenarioKey,
      services: this.services,
      pendingRecords: this.totalPending(),
      lastTelemetryAt: this.clock,
      staleAfterMs: Number.POSITIVE_INFINITY,
    });

    const now = this.clock;
    for (const component of health.components) {
      const open = this.incidents.find((incident) => incident.status === INCIDENT_STATUS.OPEN && incident.component === component.component);
      if (component.state === HEALTH.HEALTHY) {
        if (open) {
          open.status = INCIDENT_STATUS.RESOLVED;
          open.resolvedAt = now;
          this.pushEvent({
            component: component.component,
            severity: SEVERITY.INFORMATION,
            eventType: EVENT_TYPE.INCIDENT_RESOLVED,
            timestamp: now,
            incidentId: open.id,
            message: `Incident resolved: ${open.title}`,
          });
        }
        continue;
      }
      if (open) continue;
      this.incidentSeq += 1;
      const severity =
        component.state === HEALTH.UNREACHABLE ? SEVERITY.CRITICAL : component.state === HEALTH.UNHEALTHY ? SEVERITY.ERROR : SEVERITY.WARNING;
      const incident = {
        id: `inc_${this.incidentSeq}`,
        title: `${component.label} ${component.state}`,
        summary: component.reason,
        severity,
        component: component.component,
        customerId: this.scenarioKey === "database_unreachable" ? "cust_meridian" : null,
        status: INCIDENT_STATUS.OPEN,
        startedAt: now,
        resolvedAt: null,
        detectedBy: this.scenarioKey ? "scenario" : "threshold",
        signal: component.signals ?? {},
      };
      this.incidents = [incident, ...this.incidents].slice(0, INCIDENT_LIMIT);
      this.pushEvent({
        component: component.component,
        severity,
        eventType: EVENT_TYPE.INCIDENT_DETECTED,
        timestamp: now,
        incidentId: incident.id,
        message: `Incident detected: ${incident.title}`,
      });
    }
  }

  /** Deterministic recent history so the console is populated on first load. */
  backfill({ now }) {
    const random = createRandom((this.seed ^ 0x51ed270b) >>> 0);

    for (let index = 0; index < 30; index += 1) {
      const template = pickWeighted(random, EVENT_TEMPLATES, (entry) => entry.weight ?? 1);
      const customer = pick(random, this.customers);
      const service = this.serviceFor(customer.id);
      const detail = template.build(random, { regionCode: customer.regionCode, customer, service });
      this.pushEvent({
        component: template.component,
        severity: template.severity,
        eventType: template.eventType,
        customerId: customer.id,
        instanceId: template.component === COMPONENT.WINDOWS_SERVICE ? service?.id : undefined,
        timestamp: now - (index + 1) * 105_000 - intBetween(random, 0, 40_000),
        ...detail,
      });
    }

    // Authentication audit history — spread across the last eight hours.
    for (let index = 0; index < 320; index += 1) {
      const customer = pick(random, this.customers);
      const roll = random();
      const eventType = roll > 0.55 ? "LoginSucceeded" : roll > 0.4 ? "RefreshSucceeded" : roll > 0.3 ? "Logout" : roll > 0.22 ? "ClinicSwitchSucceeded" : roll > 0.15 ? "LoginFailed" : roll > 0.1 ? "CustomerVerifySucceeded" : pickWeighted(random, Object.entries(AUTH_WEIGHTS).map(([type, weight]) => ({ type, weight }))).type;
      this.pushAuth({
        customer,
        eventType,
        random,
        occurredAt: now - Math.round((index / 320) * 8 * 3_600_000) - intBetween(random, 0, 60_000),
      });
    }

    // Synchronization history across the last twelve hours.
    for (let index = 0; index < 150; index += 1) {
      const customer = pick(random, this.customers);
      const service = this.serviceFor(customer.id);
      const failed = random() < 0.12;
      const partial = !failed && random() < 0.08;
      const status = failed ? SYNC_STATUS.FAILED : partial ? SYNC_STATUS.PARTIAL : SYNC_STATUS.SUCCESS;
      const startedAt = now - (index + 1) * 290_000 - intBetween(random, 0, 120_000);
      const execution = this.buildExecution({ customer, service, startedAt, status, random });
      if (status !== SYNC_STATUS.FAILED) {
        this.lastSyncAt[customer.id] = Math.max(this.lastSyncAt[customer.id] ?? 0, execution.completedAt ?? startedAt);
      }
      this.syncExecutions.push(execution);
    }

    // Outbox row samples.
    for (let index = 0; index < 120; index += 1) {
      const customer = pick(random, this.customers);
      const roll = random();
      const status =
        roll > 0.7 ? REMOTE_OUTBOX_STATUS.COMPLETED : roll > 0.42 ? REMOTE_OUTBOX_STATUS.PENDING : roll > 0.2 ? REMOTE_OUTBOX_STATUS.PROCESSING : roll > 0.1 ? REMOTE_OUTBOX_STATUS.CONFLICT : REMOTE_OUTBOX_STATUS.ERROR;
      this.outboxSeq += 1;
      this.remoteOutbox.push({
        id: `robx_${(0x5000 + this.outboxSeq).toString(16)}`,
        customerId: customer.id,
        entityType: pickWeighted(random, ENTITY_WEIGHTS).key,
        entityId: `ent_${(0xa000 + this.outboxSeq * 7).toString(16)}`,
        operation: pickWeighted(random, OPERATION_WEIGHTS).key,
        status,
        batchId: `bat_${(0x9000 + this.outboxSeq).toString(16)}`,
        createdAt: now - (index + 1) * 180_000 - intBetween(random, 0, 90_000),
        processedAt: status === REMOTE_OUTBOX_STATUS.COMPLETED ? now - index * 120_000 : null,
        errorCode: status === REMOTE_OUTBOX_STATUS.ERROR ? pick(random, OUTBOX_ERROR_CODES) : status === REMOTE_OUTBOX_STATUS.CONFLICT ? "CONFLICT_VERSION" : null,
        errorMessage: status === REMOTE_OUTBOX_STATUS.ERROR ? "Record rejected by the remote database" : null,
      });
    }

    for (let index = 0; index < 90; index += 1) {
      const customer = pick(random, this.customers);
      const roll = random();
      const status = roll > 0.62 ? CORE_OUTBOX_STATUS.COMPLETED : roll > 0.3 ? CORE_OUTBOX_STATUS.PROCESSING : CORE_OUTBOX_STATUS.PENDING;
      this.coreSeq += 1;
      this.coreOutbox.push({
        outboxId: `cobx_${(0x6000 + this.coreSeq).toString(16)}`,
        customerId: customer.id,
        tableName: pickWeighted(random, ENTITY_WEIGHTS).key,
        operation: pickWeighted(random, OPERATION_WEIGHTS).key,
        coreId: `core_${(0xb000 + this.coreSeq * 5).toString(16)}`,
        mobileId: `mob_${(0xc000 + this.coreSeq * 5).toString(16)}`,
        status,
        batchId: `bat_${(0x9000 + this.coreSeq).toString(16)}`,
        createdAt: now - (index + 1) * 160_000 - intBetween(random, 0, 80_000),
        claimedAt: status === CORE_OUTBOX_STATUS.PENDING ? null : now - index * 90_000,
        completedAt: status === CORE_OUTBOX_STATUS.COMPLETED ? now - index * 70_000 : null,
        errorMessage: null,
      });
    }

    // Backlog history so the queue trend is populated on first load.
    const remoteTotals = this.customers.map((customer) => this.queues[OUTBOX_KIND.REMOTE].byClinic[customer.id].pending);
    const coreTotals = this.customers.map((customer) => this.queues[OUTBOX_KIND.CORE].byClinic[customer.id].pending);
    this.queueHistory = Array.from({ length: 120 }).map((_, index) => {
      const factor = 0.72 + hash01(this.seed ^ 0x7a11, index) * 0.56;
      return {
        t: now - (120 - index) * 60_000,
        remote: remoteTotals.map((value) => Math.round(value * factor)),
        core: coreTotals.map((value) => Math.round(value * factor)),
      };
    });

    backfillObservability(this, now);

    this.events.sort((a, b) => b.timestamp - a.timestamp);
    this.authEvents.sort((a, b) => b.occurredAt - a.occurredAt);
    this.syncExecutions.sort((a, b) => b.startedAt - a.startedAt);
    this.remoteOutbox.sort((a, b) => b.createdAt - a.createdAt);
    this.coreOutbox.sort((a, b) => b.createdAt - a.createdAt);
  }
}

export function createSimulationEngine(options) {
  return new SimulationEngine(options);
}