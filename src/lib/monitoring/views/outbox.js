import { CHART_COLORS } from "../../chart-theme.js";
import { formatDecimal, formatNumber } from "../../format.js";
import {
  CORE_OUTBOX_STATUS,
  HEALTH,
  OUTBOX_KIND,
  OUTBOX_KIND_LABEL,
  OUTBOX_OPERATION_LABEL,
  OUTBOX_STATUS_LABEL,
  OUTBOX_STATUSES,
  REMOTE_OUTBOX_STATUS,
  entityLabel,
  getRange,
} from "../contracts.js";
import { THRESHOLDS } from "../health.js";
import { countBy, queryList, telemetryBlock, windowFor } from "./shared.js";

export const OUTBOX_STATUS_COLORS = {
  [REMOTE_OUTBOX_STATUS.PENDING]: CHART_COLORS.amber,
  [REMOTE_OUTBOX_STATUS.PROCESSING]: CHART_COLORS.blue,
  [REMOTE_OUTBOX_STATUS.COMPLETED]: CHART_COLORS.green,
  [REMOTE_OUTBOX_STATUS.CONFLICT]: CHART_COLORS.violet,
  [REMOTE_OUTBOX_STATUS.ERROR]: CHART_COLORS.red,
};

const OPERATION_COLORS = {
  create: CHART_COLORS.green,
  update: CHART_COLORS.blue,
  delete: CHART_COLORS.red,
};

const STUCK_AFTER_MS = 15 * 60_000;

function emptyTotals() {
  return { pending: 0, processing: 0, completed: 0, conflict: 0, error: 0, oldestPendingAt: null, byEntity: new Map(), byOperation: new Map() };
}

function addToTotals(totals, queue) {
  totals.pending += queue.pending;
  totals.processing += queue.processing;
  totals.completed += queue.completed;
  totals.conflict += queue.conflict ?? 0;
  totals.error += queue.error ?? 0;
  if (queue.oldestPendingAt && (!totals.oldestPendingAt || queue.oldestPendingAt < totals.oldestPendingAt)) totals.oldestPendingAt = queue.oldestPendingAt;
  for (const entry of queue.byEntity ?? []) totals.byEntity.set(entry.key, (totals.byEntity.get(entry.key) ?? 0) + entry.value);
  for (const entry of queue.byOperation ?? []) totals.byOperation.set(entry.key, (totals.byOperation.get(entry.key) ?? 0) + entry.value);
  return totals;
}

function toBars(map, labelFor, colorFor) {
  return [...map.entries()]
    .filter(([, value]) => value > 0)
    .map(([key, value]) => ({ key, label: labelFor(key), count: value, color: colorFor(key) }))
    .sort((a, b) => b.count - a.count);
}

/**
 * Outbox queue view model.
 *
 * The two outboxes keep their own status models: the Core outbox has no
 * conflict or error status, and nothing here invents one. Aggregates come from
 * per-clinic queue counters; individual rows are a bounded sample.
 */
export function buildOutbox(snapshot, options = {}) {
  const {
    rangeKey = "24h",
    customerId = null,
    filters = {},
    remoteSort = { key: "createdAt", dir: "desc" },
    coreSort = { key: "createdAt", dir: "desc" },
    remotePage = 1,
    corePage = 1,
    pageSize = 12,
    staleAfterMs = 180_000,
    realNow = Date.now(),
  } = options;

  const range = getRange(rangeKey);
  const now = snapshot.clock;
  const { from, to, bucketMinutes } = windowFor(range, now);

  const scopedCustomers = snapshot.customers.filter((customer) => !customerId || customer.id === customerId);
  const scopedIds = new Set(scopedCustomers.map((customer) => customer.id));

  const remote = scopedCustomers.reduce((totals, customer) => addToTotals(totals, snapshot.queues[OUTBOX_KIND.REMOTE].byClinic[customer.id]), emptyTotals());
  const core = scopedCustomers.reduce((totals, customer) => addToTotals(totals, snapshot.queues[OUTBOX_KIND.CORE].byClinic[customer.id]), emptyTotals());

  const remoteRows = snapshot.remoteOutbox.filter((row) => scopedIds.has(row.customerId));
  const coreRows = snapshot.coreOutbox.filter((row) => scopedIds.has(row.customerId));

  const completedRemote = remoteRows.filter((row) => row.status === REMOTE_OUTBOX_STATUS.COMPLETED && row.processedAt && row.processedAt >= from);
  const completedCore = coreRows.filter((row) => row.status === CORE_OUTBOX_STATUS.COMPLETED && row.completedAt && row.completedAt >= from);
  const completedInRange = completedRemote.length + completedCore.length;

  const processingDurations = [
    ...completedRemote.filter((row) => row.processedAt).map((row) => row.processedAt - row.createdAt),
    ...completedCore.filter((row) => row.completedAt).map((row) => row.completedAt - row.createdAt),
  ];
  const averageProcessingMs = processingDurations.length > 0 ? processingDurations.reduce((sum, value) => sum + value, 0) / processingDurations.length : 0;

  const stuckRemote = remoteRows.filter((row) => row.status === REMOTE_OUTBOX_STATUS.PROCESSING && now - row.createdAt > STUCK_AFTER_MS);
  const stuckCore = coreRows.filter((row) => row.status === CORE_OUTBOX_STATUS.PROCESSING && row.claimedAt && now - row.claimedAt > STUCK_AFTER_MS);
  const stuckCount = stuckRemote.length + stuckCore.length;

  const oldestPendingAt = [remote.oldestPendingAt, core.oldestPendingAt].filter(Boolean).sort((a, b) => a - b)[0] ?? null;
  const oldestAgeMs = oldestPendingAt ? now - oldestPendingAt : 0;
  const totalPending = remote.pending + core.pending;

  const history = (snapshot.queueHistory ?? []).filter((point) => point.t >= from);
  const growth = history.map((point) => {
    const indices = scopedCustomers.map((customer) => snapshot.customers.findIndex((item) => item.id === customer.id));
    return {
      t: point.t,
      remote: indices.reduce((sum, index) => sum + (point.remote[index] ?? 0), 0),
      core: indices.reduce((sum, index) => sum + (point.core[index] ?? 0), 0),
    };
  });
  const baseline = growth.length > 0 ? growth[0].remote + growth[0].core : totalPending;
  const growthDelta = totalPending - baseline;

  const byClinic = scopedCustomers
    .map((customer) => {
      const clinicRemote = snapshot.queues[OUTBOX_KIND.REMOTE].byClinic[customer.id];
      const clinicCore = snapshot.queues[OUTBOX_KIND.CORE].byClinic[customer.id];
      return {
        id: customer.id,
        name: customer.name,
        code: customer.code,
        remote: clinicRemote.pending,
        core: clinicCore.pending,
        pending: clinicRemote.pending + clinicCore.pending,
        processing: clinicRemote.processing + clinicCore.processing,
        failed: clinicRemote.error + clinicRemote.conflict,
        oldestAgeMs: clinicRemote.oldestPendingAt ? now - clinicRemote.oldestPendingAt : null,
        href: `/clinics/${customer.id}`,
      };
    })
    .sort((a, b) => b.pending - a.pending);

  const kpis = [
    {
      id: "remote_pending",
      label: "Remote outbox pending",
      value: remote.pending,
      display: formatNumber(remote.pending),
      state: remote.pending > THRESHOLDS.syncBacklogRecords.healthy ? (remote.pending > THRESHOLDS.syncBacklogRecords.degraded ? HEALTH.UNHEALTHY : HEALTH.DEGRADED) : HEALTH.HEALTHY,
      context: `${formatNumber(remote.processing)} processing`,
      tooltip: "Records waiting in the remote mobile database outbox. Pending is the only backlog state that grows.",
      href: "/monitoring/outbox-queues",
    },
    {
      id: "core_pending",
      label: "Core outbox pending",
      value: core.pending,
      display: formatNumber(core.pending),
      context: `${formatNumber(core.processing)} claimed`,
      tooltip: "Records waiting in the Core database outbox. This outbox only supports pending, processing and completed.",
    },
    {
      id: "total_pending",
      label: "Total pending",
      value: totalPending,
      display: formatNumber(totalPending),
      delta: {
        display: `${growthDelta >= 0 ? "+" : "−"}${formatNumber(Math.abs(growthDelta))}`,
        tone: growthDelta > 0 ? "negative" : growthDelta < 0 ? "positive" : "neutral",
      },
      context: `since ${range.label} window start`,
      tooltip: "Both outboxes combined. Growth against the start of the selected range.",
    },
    {
      id: "processing",
      label: "Processing now",
      value: remote.processing + core.processing,
      display: formatNumber(remote.processing + core.processing),
      context: `${formatNumber(stuckCount)} potentially stuck`,
      state: stuckCount > 0 ? HEALTH.DEGRADED : undefined,
      tooltip: "Records claimed by a worker. A record processing for more than 15 minutes is flagged as potentially stuck.",
    },
    {
      id: "completed",
      label: "Completed in range",
      value: completedInRange,
      display: formatNumber(completedInRange),
      context: "completed rows in the sample",
      tooltip: "Completed rows present in the bounded row sample whose completion falls inside the selected range.",
    },
    {
      id: "failed",
      label: "Failed and conflicted",
      value: remote.error + remote.conflict,
      display: formatNumber(remote.error + remote.conflict),
      state: remote.error + remote.conflict > 0 ? HEALTH.DEGRADED : HEALTH.HEALTHY,
      context: `${formatNumber(remote.error)} error · ${formatNumber(remote.conflict)} conflict`,
      tooltip: "Remote outbox records in error or conflict. The Core outbox has no such statuses.",
    },
    {
      id: "oldest",
      label: "Oldest pending",
      value: Math.round(oldestAgeMs / 60_000),
      display: `${formatDecimal(oldestAgeMs / 60_000, 0)}m`,
      state: oldestAgeMs > 60 * 60_000 ? HEALTH.UNHEALTHY : oldestAgeMs > 15 * 60_000 ? HEALTH.DEGRADED : HEALTH.HEALTHY,
      context: "age of the oldest unprocessed record",
      tooltip: "Age of the oldest record still waiting in either outbox for this scope.",
    },
    {
      id: "stuck",
      label: "Potentially stuck",
      value: stuckCount,
      display: formatNumber(stuckCount),
      state: stuckCount > THRESHOLDS.outboxStuckRecords.degraded ? HEALTH.UNHEALTHY : stuckCount > 0 ? HEALTH.DEGRADED : HEALTH.HEALTHY,
      context: "processing over 15 minutes",
      tooltip: "Records stuck in processing past the expected duration. They may be waiting on a blocked batch.",
    },
    {
      id: "processing_time",
      label: "Processing duration",
      value: Math.round(averageProcessingMs),
      display: `${formatDecimal(averageProcessingMs / 1000, 1)}s`,
      context: "mean of completed rows",
      tooltip: "Mean time between record creation and completion for completed rows in the sample.",
    },
    {
      id: "clinics_backlogged",
      label: "Backlogged clinics",
      value: byClinic.filter((clinic) => clinic.pending > THRESHOLDS.syncBacklogRecords.healthy).length,
      display: formatNumber(byClinic.filter((clinic) => clinic.pending > THRESHOLDS.syncBacklogRecords.healthy).length),
      context: `${formatNumber(byClinic.length)} clinics in scope`,
      tooltip: "Clinics whose combined pending records exceed the warning backlog threshold.",
    },
  ];

  const baseFilters = (row) => !customerId || row.customerId === customerId;

  const remoteTable = queryList(snapshot.remoteOutbox, {
    filters: [
      baseFilters,
      (row) => !filters.status || row.status === filters.status,
      (row) => !filters.operation || row.operation === filters.operation,
      (row) => !filters.entityType || row.entityType === filters.entityType,
      (row) => !filters.batchId || row.batchId === filters.batchId,
      (row) => !filters.onlyUnprocessed || row.status !== REMOTE_OUTBOX_STATUS.COMPLETED,
    ],
    search: filters.search ?? "",
    searchFields: ["id", "entityId", "batchId", "entityType", "errorCode", "errorMessage"],
    sort: remoteSort,
    sorters: { createdAt: "createdAt", status: "status", operation: "operation", entityType: "entityType", batchId: "batchId" },
    page: remotePage,
    pageSize,
  });

  const coreTable = queryList(snapshot.coreOutbox, {
    filters: [
      baseFilters,
      (row) => !filters.status || row.status === filters.status,
      (row) => !filters.operation || row.operation === filters.operation,
      (row) => !filters.entityType || row.tableName === filters.entityType,
      (row) => !filters.batchId || row.batchId === filters.batchId,
      (row) => !filters.onlyUnprocessed || row.status !== CORE_OUTBOX_STATUS.COMPLETED,
    ],
    search: filters.search ?? "",
    searchFields: ["outboxId", "coreId", "mobileId", "batchId", "tableName"],
    sort: coreSort,
    sorters: { createdAt: "createdAt", status: "status", operation: "operation", tableName: "tableName", batchId: "batchId" },
    page: corePage,
    pageSize,
  });

  return {
    generatedAt: now,
    simulated: snapshot.simulated,
    range: { key: range.key, label: range.label, from, to, bucketMinutes },
    scope: { customerId, customerName: customerId ? snapshot.customers.find((customer) => customer.id === customerId)?.name ?? null : null },
    telemetry: telemetryBlock(snapshot, { realNow, staleAfterMs }),
    kpis,
    summary: {
      remote: { ...remote, byEntity: toBars(remote.byEntity, entityLabel, () => CHART_COLORS.blue), byOperation: toBars(remote.byOperation, (key) => OUTBOX_OPERATION_LABEL[key] ?? key, (key) => OPERATION_COLORS[key] ?? CHART_COLORS.slate) },
      core: { ...core, byEntity: toBars(core.byEntity, entityLabel, () => CHART_COLORS.violet), byOperation: toBars(core.byOperation, (key) => OUTBOX_OPERATION_LABEL[key] ?? key, (key) => OPERATION_COLORS[key] ?? CHART_COLORS.slate) },
      combined: { pending: totalPending, processing: remote.processing + core.processing, oldestAgeMs, stuckCount, completedInRange, growthDelta },
    },
    charts: {
      growth,
      byClinic: byClinic.slice(0, 10).map((clinic) => ({ key: clinic.id, label: clinic.code, count: clinic.pending, color: CHART_COLORS.amber })),
      byEntity: toBars(
        new Map([...remote.byEntity.entries()].map(([key, value]) => [key, value + (core.byEntity.get(key) ?? 0)])),
        entityLabel,
        () => CHART_COLORS.cyan,
      ),
      byOperation: toBars(
        new Map([...remote.byOperation.entries()].map(([key, value]) => [key, value + (core.byOperation.get(key) ?? 0)])),
        (key) => OUTBOX_OPERATION_LABEL[key] ?? key,
        (key) => OPERATION_COLORS[key] ?? CHART_COLORS.slate,
      ),
    },
    byClinic,
    stuck: [...stuckRemote.map((row) => ({ ...row, kind: OUTBOX_KIND.REMOTE })), ...stuckCore.map((row) => ({ ...row, kind: OUTBOX_KIND.CORE }))],
    tables: { remote: remoteTable, core: coreTable },
    facets: {
      remoteStatuses: OUTBOX_STATUSES[OUTBOX_KIND.REMOTE].map((status) => ({ value: status, label: OUTBOX_STATUS_LABEL[status] })),
      coreStatuses: OUTBOX_STATUSES[OUTBOX_KIND.CORE].map((status) => ({ value: status, label: OUTBOX_STATUS_LABEL[status] })),
      operations: Object.entries(OUTBOX_OPERATION_LABEL).map(([value, label]) => ({ value, label })),
      entities: countBy([...remoteRows, ...coreRows], (row) => row.entityType ?? row.tableName).map((entry) => ({ value: entry.key, label: entityLabel(entry.key), count: entry.count })),
      batches: countBy([...remoteRows, ...coreRows], "batchId").slice(0, 40).map((entry) => ({ value: entry.key, count: entry.count })),
    },
    kindLabels: OUTBOX_KIND_LABEL,
    clinicsForFilter: snapshot.customers.map((customer) => ({ id: customer.id, name: customer.name })),
  };
}