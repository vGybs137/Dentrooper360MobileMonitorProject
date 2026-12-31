import { ADVANCED_LIMITS, SPAN_COMPONENT, SPAN_STATUS, TRACE_OPERATIONS, TRACE_STATUS, traceOperation } from "../contracts.js";
import { hashString, intBetween, pick, pickWeighted } from "../random.js";
import { summariseSpans, traceCoverage, traceWindow } from "../trace-model.js";

/**
 * Distributed trace generation.
 *
 * Spans are laid out with explicit offsets so parent/child and parallel
 * relationships are real geometry, not decoration. An incomplete trace drops
 * spans instead of inventing them: whatever is missing stays missing and the
 * trace is labelled partially captured.
 */

const PLANS = {
  mobile_sync_push: [
    { key: "mobile.sync.push", operation: "sync.push", component: SPAN_COMPONENT.MOBILE_APP, parent: null, offset: 0, share: 1 },
    { key: "mobile.sqlite.read", operation: "sqlite.outbox_read", component: SPAN_COMPONENT.MOBILE_DB, parent: "mobile.sync.push", offset: 0.04, share: 0.1 },
    { key: "backend.post_sync_push", operation: "POST /api/sync/push", component: SPAN_COMPONENT.BACKEND_API, parent: "mobile.sync.push", offset: 0.2, share: 0.66 },
    { key: "sync.validate_batch", operation: "validate_batch", component: SPAN_COMPONENT.SYNC_ENGINE, parent: "backend.post_sync_push", offset: 0.24, share: 0.16 },
    { key: "remote.upsert_batch", operation: "db.batch_upsert", component: SPAN_COMPONENT.REMOTE_DB, parent: "backend.post_sync_push", offset: 0.44, share: 0.38 },
    { key: "backend.queue_ack", operation: "outbox.acknowledge", component: SPAN_COMPONENT.BACKEND_API, parent: "backend.post_sync_push", offset: 0.9, share: 0.07 },
  ],
  mobile_sync_pull: [
    { key: "mobile.sync.pull", operation: "sync.pull", component: SPAN_COMPONENT.MOBILE_APP, parent: null, offset: 0, share: 1 },
    { key: "backend.get_sync_pull", operation: "GET /api/sync/pull", component: SPAN_COMPONENT.BACKEND_API, parent: "mobile.sync.pull", offset: 0.15, share: 0.62 },
    { key: "sync.collect_changes", operation: "collect_changes", component: SPAN_COMPONENT.SYNC_ENGINE, parent: "backend.get_sync_pull", offset: 0.18, share: 0.22 },
    { key: "remote.select_changes", operation: "db.select_changes", component: SPAN_COMPONENT.REMOTE_DB, parent: "backend.get_sync_pull", offset: 0.42, share: 0.3 },
    { key: "mobile.sqlite.write", operation: "sqlite.apply_changes", component: SPAN_COMPONENT.MOBILE_DB, parent: "mobile.sync.pull", offset: 0.82, share: 0.14 },
  ],
  core_batch_push: [
    { key: "service.core_push", operation: "core.push_batch", component: SPAN_COMPONENT.WINDOWS_SERVICE, parent: null, offset: 0, share: 1 },
    { key: "service.claim_outbox", operation: "outbox.claim_batch", component: SPAN_COMPONENT.WINDOWS_SERVICE, parent: "service.core_push", offset: 0.03, share: 0.08 },
    { key: "core.select_batch", operation: "db.select_batch", component: SPAN_COMPONENT.CORE_DB, parent: "service.core_push", offset: 0.12, share: 0.22 },
    { key: "core.merge_batch", operation: "db.merge_batch", component: SPAN_COMPONENT.CORE_DB, parent: "service.core_push", offset: 0.38, share: 0.34 },
    { key: "service.validate_records", operation: "validate_records", component: SPAN_COMPONENT.WINDOWS_SERVICE, parent: "service.core_push", offset: 0.74, share: 0.1 },
    { key: "backend.ack_batch", operation: "POST /api/sync/ack", component: SPAN_COMPONENT.BACKEND_API, parent: "service.core_push", offset: 0.86, share: 0.1 },
  ],
  auth_login: [
    { key: "mobile.auth.login", operation: "auth.login", component: SPAN_COMPONENT.MOBILE_APP, parent: null, offset: 0, share: 1 },
    { key: "backend.post_auth_login", operation: "POST /api/auth/login", component: SPAN_COMPONENT.BACKEND_API, parent: "mobile.auth.login", offset: 0.18, share: 0.58 },
    { key: "identity.verify_credentials", operation: "identity.verify", component: SPAN_COMPONENT.BACKEND_API, parent: "backend.post_auth_login", offset: 0.22, share: 0.2 },
    { key: "remote.user_lookup", operation: "db.user_lookup", component: SPAN_COMPONENT.REMOTE_DB, parent: "backend.post_auth_login", offset: 0.42, share: 0.26 },
    { key: "backend.issue_tokens", operation: "identity.issue_tokens", component: SPAN_COMPONENT.BACKEND_API, parent: "backend.post_auth_login", offset: 0.72, share: 0.22 },
  ],
  clinic_bootstrap: [
    { key: "mobile.clinic.bootstrap", operation: "clinic.bootstrap", component: SPAN_COMPONENT.MOBILE_APP, parent: null, offset: 0, share: 1 },
    { key: "backend.get_bootstrap", operation: "GET /api/clinics/bootstrap", component: SPAN_COMPONENT.BACKEND_API, parent: "mobile.clinic.bootstrap", offset: 0.12, share: 0.7 },
    { key: "sync.prepare_snapshot", operation: "prepare_snapshot", component: SPAN_COMPONENT.SYNC_ENGINE, parent: "backend.get_bootstrap", offset: 0.16, share: 0.3 },
    { key: "remote.snapshot_query", operation: "db.snapshot_query", component: SPAN_COMPONENT.REMOTE_DB, parent: "backend.get_bootstrap", offset: 0.48, share: 0.34 },
    { key: "mobile.sqlite.seed", operation: "sqlite.seed", component: SPAN_COMPONENT.MOBILE_DB, parent: "mobile.clinic.bootstrap", offset: 0.84, share: 0.13 },
  ],
  appointment_query: [
    { key: "backend.appointments.query", operation: "GET /api/appointments", component: SPAN_COMPONENT.BACKEND_API, parent: null, offset: 0, share: 1 },
    { key: "backend.authorize", operation: "authorize_request", component: SPAN_COMPONENT.BACKEND_API, parent: "backend.appointments.query", offset: 0.02, share: 0.14 },
    { key: "remote.appointments_by_range", operation: "db.appointments_by_range", component: SPAN_COMPONENT.REMOTE_DB, parent: "backend.appointments.query", offset: 0.2, share: 0.62 },
    { key: "backend.serialize", operation: "serialize_response", component: SPAN_COMPONENT.BACKEND_API, parent: "backend.appointments.query", offset: 0.84, share: 0.12 },
  ],
  device_pairing: [
    { key: "mobile.device.pairing", operation: "device.pairing", component: SPAN_COMPONENT.MOBILE_APP, parent: null, offset: 0, share: 1 },
    { key: "backend.post_pair_device", operation: "POST /api/devices/pair", component: SPAN_COMPONENT.BACKEND_API, parent: "mobile.device.pairing", offset: 0.16, share: 0.66 },
    { key: "remote.device_lookup", operation: "db.device_lookup", component: SPAN_COMPONENT.REMOTE_DB, parent: "backend.post_pair_device", offset: 0.4, share: 0.3 },
    { key: "backend.persist_pairing", operation: "db.persist_pairing", component: SPAN_COMPONENT.BACKEND_API, parent: "backend.post_pair_device", offset: 0.74, share: 0.2 },
  ],
  license_validation: [
    { key: "service.license.validate", operation: "license.validate", component: SPAN_COMPONENT.WINDOWS_SERVICE, parent: null, offset: 0, share: 1 },
    { key: "backend.get_license_status", operation: "GET /api/licensing/status", component: SPAN_COMPONENT.BACKEND_API, parent: "service.license.validate", offset: 0.14, share: 0.62 },
    { key: "remote.license_query", operation: "db.license_lookup", component: SPAN_COMPONENT.REMOTE_DB, parent: "backend.get_license_status", offset: 0.4, share: 0.3 },
    { key: "service.apply_entitlement", operation: "license.apply_entitlement", component: SPAN_COMPONENT.WINDOWS_SERVICE, parent: "service.license.validate", offset: 0.8, share: 0.16 },
  ],
  calendar_load: [
    { key: "mobile.calendar.load", operation: "calendar.load", component: SPAN_COMPONENT.MOBILE_APP, parent: null, offset: 0, share: 1 },
    { key: "mobile.sqlite.query_appointments", operation: "sqlite.appointments", component: SPAN_COMPONENT.MOBILE_DB, parent: "mobile.calendar.load", offset: 0.1, share: 0.34 },
    { key: "backend.get_appointments", operation: "GET /api/appointments", component: SPAN_COMPONENT.BACKEND_API, parent: "mobile.calendar.load", offset: 0.4, share: 0.42 },
    { key: "remote.appointments_range", operation: "db.appointments_by_range", component: SPAN_COMPONENT.REMOTE_DB, parent: "backend.get_appointments", offset: 0.52, share: 0.26 },
    { key: "mobile.ui.render_calendar", operation: "ui.render_calendar", component: SPAN_COMPONENT.MOBILE_APP, parent: "mobile.calendar.load", offset: 0.84, share: 0.15 },
  ],
  sync_workflow: [
    { key: "service.sync.workflow", operation: "sync.workflow", component: SPAN_COMPONENT.WINDOWS_SERVICE, parent: null, offset: 0, share: 1 },
    { key: "service.pull_remote", operation: "sync.pull_remote", component: SPAN_COMPONENT.WINDOWS_SERVICE, parent: "service.sync.workflow", offset: 0.02, share: 0.26 },
    { key: "remote.pull_changes", operation: "db.select_changes", component: SPAN_COMPONENT.REMOTE_DB, parent: "service.pull_remote", offset: 0.06, share: 0.18 },
    { key: "service.push_core", operation: "sync.push_core", component: SPAN_COMPONENT.WINDOWS_SERVICE, parent: "service.sync.workflow", offset: 0.32, share: 0.42 },
    { key: "core.select_batch", operation: "db.select_batch", component: SPAN_COMPONENT.CORE_DB, parent: "service.push_core", offset: 0.36, share: 0.14 },
    { key: "core.merge_batch", operation: "db.merge_batch", component: SPAN_COMPONENT.CORE_DB, parent: "service.push_core", offset: 0.52, share: 0.2 },
    { key: "service.reconcile", operation: "sync.reconcile", component: SPAN_COMPONENT.WINDOWS_SERVICE, parent: "service.sync.workflow", offset: 0.76, share: 0.2 },
    { key: "backend.report_run", operation: "POST /api/sync/runs", component: SPAN_COMPONENT.BACKEND_API, parent: "service.sync.workflow", offset: 0.9, share: 0.08 },
  ],
};

const OPERATION_WEIGHTS = [
  { key: "mobile_sync_push", weight: 26 },
  { key: "mobile_sync_pull", weight: 19 },
  { key: "core_batch_push", weight: 15 },
  { key: "appointment_query", weight: 12 },
  { key: "auth_login", weight: 8 },
  { key: "calendar_load", weight: 8 },
  { key: "clinic_bootstrap", weight: 5 },
  { key: "device_pairing", weight: 3 },
  { key: "license_validation", weight: 2 },
  { key: "sync_workflow", weight: 2 },
];

const ENTITIES = ["appointment", "patient", "payment", "recall", "note"];

/** Scenario → trace behaviour. Missing keys leave traces untouched. */
const TRACE_FLAGS = {
  slow_distributed_request: { operations: ["mobile_sync_push", "appointment_query", "mobile_sync_pull"], factor: 3.6 },
  failed_database_span: { operations: ["appointment_query"], fail: { key: "remote.appointments_by_range", code: "DB_QUERY_TIMEOUT" } },
  incomplete_distributed_trace: { incomplete: true },
  parallel_span_execution: { parallel: true },
  authentication_failure: { operations: ["auth_login"], fail: { key: "identity.verify_credentials", code: "AUTH_INVALID_CREDENTIALS" } },
  slow_database_query: { operations: ["appointment_query"], factor: 4.4 },
  sync_validation_failure: { operations: ["mobile_sync_push"], fail: { key: "sync.validate_batch", code: "SYNC_VALIDATION_FAILED" } },
  network_timeout: { operations: ["mobile_sync_push"], fail: { key: "backend.post_sync_push", code: "NETWORK_TIMEOUT" } },
  database_transaction_failure: { operations: ["core_batch_push"], fail: { key: "core.merge_batch", code: "DB_TRANSACTION_FAILED" } },
  service_version_sync_failure: { operations: ["core_batch_push"], fail: { key: "service.claim_outbox", code: "SERVICE_VERSION_MISMATCH" } },
  api_latency_after_deployment: { operations: ["mobile_sync_pull", "clinic_bootstrap", "appointment_query"], factor: 2.8 },
  phase3_concurrent_failures: { factor: 2.1 },
};

function attributesFor(template, random, { status, operationKey }) {
  const attributes = {};
  if (template.component === SPAN_COMPONENT.BACKEND_API) {
    attributes["http.method"] = template.operation.startsWith("POST") ? "POST" : "GET";
    attributes["http.route"] = template.operation.split(" ")[1] ?? "/api";
    attributes["http.status_code"] = status;
    attributes["bytes.in"] = intBetween(random, 180, 3_200);
    attributes["bytes.out"] = intBetween(random, 400, 18_000);
  }
  if (template.component === SPAN_COMPONENT.REMOTE_DB || template.component === SPAN_COMPONENT.CORE_DB || template.component === SPAN_COMPONENT.MOBILE_DB) {
    attributes["db.system"] = template.component === SPAN_COMPONENT.MOBILE_DB ? "sqlite" : "sqlserver";
    attributes["db.operation"] = template.operation.replace("db.", "");
    attributes["db.fingerprint"] = template.component === SPAN_COMPONENT.MOBILE_DB ? "q_sqlite_appointments" : "q_appointments_by_range";
    attributes["records.count"] = intBetween(random, 1, 240);
  }
  if (template.component === SPAN_COMPONENT.SYNC_ENGINE || template.component === SPAN_COMPONENT.WINDOWS_SERVICE) {
    attributes["sync.direction"] = operationKey === "mobile_sync_pull" ? "pull" : "push";
    attributes["sync.entity"] = pick(random, ENTITIES);
    attributes["sync.batch_id"] = `bat_${intBetween(random, 0x9000, 0x9fff).toString(16)}`;
    attributes["records.count"] = intBetween(random, 4, 420);
    attributes["retry.count"] = random() > 0.82 ? intBetween(random, 1, 3) : 0;
    attributes["queue.depth"] = intBetween(random, 0, 320);
  }
  if (template.key === "sync.validate_batch") {
    attributes["validation.stage"] = pick(random, ["schema", "references", "constraints", "version"]);
    attributes["validation.result"] = status >= 400 ? "failed" : "passed";
  }
  return attributes;
}

/** hashString returns a number; identifiers need a stable hex suffix. */
function hexSuffix(value) {
  return Math.abs(hashString(value)).toString(16).padStart(8, "0");
}

function traceIdFor(engine) {
  engine.advanced.traceSeq += 1;
  return `trc_${(0x1a000 + engine.advanced.traceSeq).toString(16)}`;
}

function spanIdFor(engine) {
  engine.advanced.spanSeq += 1;
  return `spn_${(0x2b000 + engine.advanced.spanSeq).toString(16)}`;
}

export function createTrace(engine, random, { at, operationKey, forceIncomplete = false }) {
  const operation = traceOperation(operationKey) ?? TRACE_OPERATIONS[0];
  const plan = PLANS[operationKey] ?? PLANS.mobile_sync_push;
  const flags = engine.advanced?.flags ?? {};
  const flag = TRACE_FLAGS[Object.keys(TRACE_FLAGS).find((key) => flags[key] && (TRACE_FLAGS[key].operations ?? []).includes(operationKey))] ?? null;
  const globalFactor = flags.phase3ConcurrentFailures ? 2.1 : 1;
  const factor = (0.8 + random() * 0.46) * (flag?.factor ?? 1) * globalFactor;
  const base = Math.max(12, Math.round(operation.baseDurationMs * factor));
  const incomplete = forceIncomplete || Boolean(flags.incompleteDistributedTrace);
  const parallel = Boolean(flags.parallelSpanExecution);

  const customer = pick(random, engine.customers);
  const clinicDevices = engine.devices.filter((device) => device.customerId === customer.id);
  const device = clinicDevices.length > 0 && operation.component === SPAN_COMPONENT.MOBILE_APP ? pick(random, clinicDevices) : null;
  const mobileRelease = engine.advanced.releases.find((release) => release.component === "mobile_app" && release.status === "current");

  const ids = new Map();
  for (const template of plan) ids.set(template.key, spanIdFor(engine));

  const spans = [];
  const dropped = [];
  for (const template of plan) {
    const isRoot = template.parent === null;
    if (incomplete && !isRoot && random() < 0.42) {
      dropped.push(template.key);
      continue;
    }
    const failed = flag?.fail?.key === template.key || (!flag && !isRoot && random() < 0.015);
    const status = failed ? 400 + intBetween(random, 0, 99) : 200;
    const durationMs = Math.max(1, Math.round(base * template.share * (0.9 + random() * 0.2)));
    spans.push({
      spanId: ids.get(template.key),
      parentSpanId: template.parent ? ids.get(template.parent) ?? null : null,
      operation: template.operation,
      component: template.component,
      startOffsetMs: Math.round(base * template.offset),
      durationMs,
      status: failed ? SPAN_STATUS.ERROR : SPAN_STATUS.OK,
      errorCode: failed ? flag?.fail?.code ?? "UNHANDLED_EXCEPTION" : null,
      attributes: attributesFor(template, random, { status, operationKey }),
    });
  }

  if (parallel && operationKey === "core_batch_push") {
    const root = spans.find((span) => span.parentSpanId === null);
    if (root) {
      const offset = Math.round(base * 0.4);
      ENTITIES.slice(0, 4).forEach((entity, index) => {
        spans.push({
          spanId: spanIdFor(engine),
          parentSpanId: root.spanId,
          operation: `entity.${entity}.process`,
          component: SPAN_COMPONENT.WINDOWS_SERVICE,
          startOffsetMs: offset,
          durationMs: Math.round(base * (0.18 + index * 0.03)),
          status: SPAN_STATUS.OK,
          errorCode: null,
          attributes: { "sync.entity": entity, "records.count": intBetween(random, 8, 120) },
        });
      });
    }
  }

  const window = traceWindow(spans);
  const summary = summariseSpans(spans);
  const status = summary.failedSpans > 0 ? TRACE_STATUS.ERROR : incomplete ? TRACE_STATUS.INCOMPLETE : TRACE_STATUS.OK;
  const logMatch = engine.logs.length > 0 && random() > 0.5 ? pick(random, engine.logs) : null;

  const trace = {
    traceId: traceIdFor(engine),
    operationKey,
    operation: operation.label,
    kind: operation.kind,
    originComponent: operation.component,
    customerId: customer.id,
    deviceId: device?.id ?? null,
    startedAt: at - window.durationMs,
    durationMs: window.durationMs,
    status,
    spans,
    spanCount: summary.spanCount,
    failedSpans: summary.failedSpans,
    components: summary.components,
    errorCodes: summary.errorCodes,
    appVersion: device?.version ?? mobileRelease?.version ?? null,
    sampled: !incomplete,
    missingSpans: dropped.length,
    correlationId: logMatch?.correlationId ?? `cor_${hexSuffix(`${engine.clock}:${engine.advanced.traceSeq}`)}`,
    workflowId: null,
    uninstrumentedMs: traceCoverage(spans, window.durationMs).gaps.reduce((sum, gap) => sum + gap.durationMs, 0),
  };

  if (operationKey === "sync_workflow") {
    engine.advanced.workflowSeq += 1;
    const workflowId = `wf_${(0x7c000 + engine.advanced.workflowSeq).toString(16)}`;
    trace.workflowId = workflowId;
    const finished = at < engine.clock - 60_000;
    engine.advanced.workflows = [
      {
        id: workflowId,
        name: operation.label,
        customerId: customer.id,
        serviceInstanceId: engine.serviceFor(customer.id)?.id ?? null,
        startedAt: trace.startedAt,
        finishedAt: finished ? trace.startedAt + trace.durationMs : null,
        status: finished ? (summary.failedSpans > 0 ? TRACE_STATUS.ERROR : TRACE_STATUS.OK) : "running",
        traceIds: [trace.traceId],
        batchIds: [`bat_${intBetween(random, 0x9000, 0x9fff).toString(16)}`],
      },
      ...engine.advanced.workflows,
    ].slice(0, ADVANCED_LIMITS.workflows);
  } else if (engine.advanced.workflows.length > 0 && random() > 0.6) {
    const workflow = engine.advanced.workflows.find((entry) => entry.status === "running");
    if (workflow) {
      workflow.traceIds = [...new Set([...workflow.traceIds, trace.traceId])].slice(0, 12);
      trace.workflowId = workflow.id;
    }
  }

  return trace;
}

export function pushTrace(engine, trace) {
  engine.advanced.traces = [trace, ...engine.advanced.traces].slice(0, ADVANCED_LIMITS.traces);
}

export function initTraces(engine, now) {
  engine.advanced.traceSeq = 0;
  engine.advanced.spanSeq = 0;
  engine.advanced.workflowSeq = 0;
  engine.advanced.traces = [];
  engine.advanced.workflows = [];
  backfillTraces(engine, now);
}

export function backfillTraces(engine, now) {
  let seed = hashString(`traces:${engine.seed}`);
  const random = () => {
    seed = (seed * 1_664_525 + 1_013_904_223) % 4_294_967_296;
    return seed / 4_294_967_296;
  };
  for (let index = 0; index < 46; index += 1) {
    const operationKey = pickWeighted(random, OPERATION_WEIGHTS).key;
    pushTrace(engine, createTrace(engine, random, { at: now - intBetween(random, 30_000, 5 * 3_600_000), operationKey }));
  }
}

export function tickTraces(engine, random) {
  const count = intBetween(random, 1, ADVANCED_LIMITS.tracesPerTick);
  for (let index = 0; index < count; index += 1) {
    const operationKey = pickWeighted(random, OPERATION_WEIGHTS).key;
    pushTrace(engine, createTrace(engine, random, { at: engine.clock - intBetween(random, 0, 5_000), operationKey }));
  }
}