import { CHART_COLORS } from "../../chart-theme.js";
import { formatDecimal, formatNumber, formatPercent } from "../../format.js";
import {
  HEALTH,
  SYNC_DIRECTION,
  SYNC_DIRECTION_LABEL,
  SYNC_ENTITY_REGISTRY,
  SYNC_STATUS,
  SYNC_STATUS_LABEL,
  entityLabel,
  getRange,
} from "../contracts.js";
import { THRESHOLDS } from "../health.js";
import { percentile, seriesFor, sumSeries } from "../metrics.js";
import { countBy, distribution, queryList, sumBy, telemetryBlock, windowFor } from "./shared.js";

/** Direction split of the execution total. Shares sum to 1 by construction. */
const DIRECTION_SHARES = {
  [SYNC_DIRECTION.CORE_PUSH]: 0.24,
  [SYNC_DIRECTION.CORE_PULL]: 0.21,
  [SYNC_DIRECTION.MOBILE_PUSH]: 0.25,
  [SYNC_DIRECTION.MOBILE_PULL]: 0.21,
  [SYNC_DIRECTION.CORE_ACK]: 0.09,
};

const DIRECTION_COLORS = {
  [SYNC_DIRECTION.CORE_PUSH]: CHART_COLORS.blue,
  [SYNC_DIRECTION.CORE_PULL]: CHART_COLORS.teal,
  [SYNC_DIRECTION.MOBILE_PUSH]: CHART_COLORS.violet,
  [SYNC_DIRECTION.MOBILE_PULL]: CHART_COLORS.cyan,
  [SYNC_DIRECTION.CORE_ACK]: CHART_COLORS.slate,
};

/**
 * Synchronization view model.
 *
 * Volume KPIs and the trend charts come from the metric layer (range-wide,
 * deterministic). Execution-level figures — durations, retries, conflicts,
 * running runs — come from the bounded execution buffer, and each KPI says so
 * in its tooltip.
 */
export function buildSync(snapshot, options = {}) {
  const {
    rangeKey = "24h",
    customerId = null,
    filters = {},
    sort = { key: "startedAt", dir: "desc" },
    page = 1,
    pageSize = 15,
    staleAfterMs = 180_000,
    realNow = Date.now(),
  } = options;

  const range = getRange(rangeKey);
  const now = snapshot.clock;
  const { from, to, bucketMinutes } = windowFor(range, now);
  const seed = snapshot.seed ?? 20260101;
  const scenarioKey = snapshot.scenarioKey ?? null;
  const scope = { seed, customerId, scenarioKey };

  const metric = (key) => seriesFor(key, { from, to, bucketMinutes, ...scope });
  const total = (key) => sumSeries(metric(key));

  const successSeries = metric("sync.success");
  const failedSeries = metric("sync.failed");
  const partialSeries = metric("sync.partial");

  const successTotal = Math.round(sumSeries(successSeries));
  const failedTotal = Math.round(sumSeries(failedSeries));
  const partialTotal = Math.round(sumSeries(partialSeries));
  const executionsTotal = successTotal + failedTotal + partialTotal;
  const successRate = executionsTotal > 0 ? (successTotal / executionsTotal) * 100 : 0;

  const trend = successSeries.map((point, index) => ({
    t: point.t,
    success: Math.round(point.value),
    partial: Math.round(partialSeries[index]?.value ?? 0),
    failed: Math.round(failedSeries[index]?.value ?? 0),
  }));

  const directionVolume = successSeries.map((point, index) => {
    const bucketTotal = Math.round(point.value + (failedSeries[index]?.value ?? 0) + (partialSeries[index]?.value ?? 0));
    const entry = { t: point.t };
    for (const [key, share] of Object.entries(DIRECTION_SHARES)) entry[key] = Math.round(bucketTotal * share);
    return entry;
  });

  const recordsSeries = {
    created: metric("sync.records.created"),
    updated: metric("sync.records.updated"),
    deleted: metric("sync.records.deleted"),
    failed: metric("sync.records.failed"),
  };
  const recordTotals = Object.fromEntries(Object.entries(recordsSeries).map(([key, points]) => [key, Math.round(sumSeries(points))]));
  const recordsChart = recordsSeries.created.map((point, index) => ({
    t: point.t,
    created: Math.round(point.value),
    updated: Math.round(recordsSeries.updated[index]?.value ?? 0),
    deleted: Math.round(recordsSeries.deleted[index]?.value ?? 0),
    failed: Math.round(recordsSeries.failed[index]?.value ?? 0),
  }));

  const durationSeries = metric("sync.duration.p50").map((point, index) => ({
    t: point.t,
    p50: Math.round(point.value),
    p95: Math.round(metric("sync.duration.p95")[index]?.value ?? 0),
  }));

  const inScope = (execution) => (!customerId || execution.customerId === customerId) && execution.startedAt >= from && execution.startedAt <= to;
  const scopedExecutions = snapshot.syncExecutions.filter(inScope);
  const completed = scopedExecutions.filter((execution) => execution.completedAt);
  const durations = completed.map((execution) => execution.durationMs).filter((value) => Number.isFinite(value));
  const averageDuration = durations.length > 0 ? durations.reduce((sum, value) => sum + value, 0) / durations.length : 0;
  const running = snapshot.syncExecutions.filter((execution) => execution.status === SYNC_STATUS.RUNNING && (!customerId || execution.customerId === customerId));
  const retries = sumBy(completed, "retryCount");
  const conflicts = sumBy(completed, "conflictCount");

  const entityTotals = new Map();
  for (const execution of scopedExecutions) {
    for (const result of execution.entityResults ?? []) {
      const current = entityTotals.get(result.entityType) ?? { created: 0, updated: 0, deleted: 0, failed: 0 };
      current.created += result.created;
      current.updated += result.updated;
      current.deleted += result.deleted;
      current.failed += result.failed;
      entityTotals.set(result.entityType, current);
    }
  }
  const entityRows = [...entityTotals.entries()]
    .map(([key, counts]) => ({ key, label: entityLabel(key), ...counts, total: counts.created + counts.updated + counts.deleted + counts.failed }))
    .sort((a, b) => b.total - a.total);

  const hours = Math.max(1, range.minutes / 60);
  const throughput = Math.round((recordTotals.created + recordTotals.updated + recordTotals.deleted) / hours);

  const clinics = snapshot.customers
    .filter((customer) => !customerId || customer.id === customerId)
    .map((customer) => {
      const lastSyncAt = snapshot.lastSyncAt?.[customer.id] ?? null;
      const ageMs = lastSyncAt ? now - lastSyncAt : null;
      const delayed = !lastSyncAt || ageMs > THRESHOLDS.syncFreshnessMs.healthy;
      const clinicExecutions = scopedExecutions.filter((execution) => execution.customerId === customer.id);
      const clinicFailed = clinicExecutions.filter((execution) => execution.status === SYNC_STATUS.FAILED).length;
      return {
        id: customer.id,
        name: customer.name,
        code: customer.code,
        lastSyncAt,
        ageMs,
        delayed,
        state: !lastSyncAt ? HEALTH.UNKNOWN : ageMs > THRESHOLDS.syncFreshnessMs.degraded ? HEALTH.UNHEALTHY : delayed ? HEALTH.DEGRADED : HEALTH.HEALTHY,
        executions: clinicExecutions.length,
        failed: clinicFailed,
        href: `/clinics/${customer.id}`,
      };
    })
    .sort((a, b) => (b.ageMs ?? Number.POSITIVE_INFINITY) - (a.ageMs ?? Number.POSITIVE_INFINITY));

  const delayedClinics = clinics.filter((clinic) => clinic.delayed);

  const kpis = [
    {
      id: "executions_total",
      label: "Sync executions",
      value: executionsTotal,
      display: formatNumber(executionsTotal),
      context: `${formatNumber(successTotal)} succeeded · ${formatNumber(partialTotal)} partial`,
      tooltip: "All synchronization executions in the selected range, across every direction. Estate estimate from the metric layer.",
    },
    {
      id: "success",
      label: "Successful",
      value: successTotal,
      display: formatNumber(successTotal),
      state: HEALTH.HEALTHY,
      context: `${formatPercent(successRate, 1)} success rate`,
      tooltip: "Executions that completed with no failed records in the selected range.",
    },
    {
      id: "partial",
      label: "Partially successful",
      value: partialTotal,
      display: formatNumber(partialTotal),
      state: partialTotal > 0 ? HEALTH.DEGRADED : HEALTH.HEALTHY,
      context: `${formatNumber(recordTotals.failed)} failed records`,
      tooltip: "Executions that completed but rejected one or more records. The failed records stay in the outbox for retry.",
    },
    {
      id: "failed",
      label: "Failed",
      value: failedTotal,
      display: formatNumber(failedTotal),
      state: failedTotal > 0 ? HEALTH.DEGRADED : HEALTH.HEALTHY,
      context: `${formatNumber(retries)} retries in buffer`,
      tooltip: "Executions that did not complete. Failures are retried by the Windows service, not by the console.",
    },
    {
      id: "running",
      label: "Running now",
      value: running.length,
      display: formatNumber(running.length),
      context: running.some((execution) => execution.stuck) ? "includes a stuck batch" : "in the execution buffer",
      state: running.some((execution) => execution.stuck) ? HEALTH.UNHEALTHY : undefined,
      tooltip: "Executions currently in progress. A run older than its expected duration is reported as stuck.",
    },
    {
      id: "success_rate",
      label: "Success rate",
      value: Number(successRate.toFixed(1)),
      display: formatDecimal(successRate, 1),
      unit: "%",
      state: successRate >= THRESHOLDS.syncSuccessPct.healthy ? HEALTH.HEALTHY : successRate >= THRESHOLDS.syncSuccessPct.degraded ? HEALTH.DEGRADED : HEALTH.UNHEALTHY,
      context: "successful ÷ all executions",
      tooltip: "Successful executions divided by every execution in range. Healthy at 98% or above.",
    },
    {
      id: "avg_duration",
      label: "Average duration",
      value: Math.round(averageDuration),
      display: `${formatDecimal(averageDuration / 1000, 1)}s`,
      context: `${formatNumber(completed.length)} completed in buffer`,
      tooltip: "Mean execution duration of completed runs in the buffer, for the selected range and scope.",
    },
    {
      id: "p50",
      label: "P50 duration",
      value: Math.round(percentile(durations, 0.5)),
      display: `${formatDecimal(percentile(durations, 0.5) / 1000, 1)}s`,
      context: "median completed run",
      tooltip: "Median execution duration of completed runs in the buffer.",
    },
    {
      id: "p95",
      label: "P95 duration",
      value: Math.round(percentile(durations, 0.95)),
      display: `${formatDecimal(percentile(durations, 0.95) / 1000, 1)}s`,
      context: "slowest 5% of runs",
      tooltip: "95th percentile execution duration of completed runs in the buffer.",
    },
    {
      id: "records_created",
      label: "Records created",
      value: recordTotals.created,
      display: formatNumber(recordTotals.created),
      context: `${formatNumber(recordTotals.updated)} updated`,
      tooltip: "Records inserted by synchronization in the selected range, summed across entity types.",
    },
    {
      id: "records_deleted",
      label: "Records deleted",
      value: recordTotals.deleted,
      display: formatNumber(recordTotals.deleted),
      context: `${formatNumber(recordTotals.failed)} failed`,
      tooltip: "Records deleted by synchronization in the selected range, summed across entity types.",
    },
    {
      id: "throughput",
      label: "Throughput",
      value: throughput,
      display: formatNumber(throughput),
      unit: "rec/h",
      context: "created, updated and deleted",
      tooltip: "Records synchronized per hour across the selected range.",
    },
    {
      id: "retries",
      label: "Retries",
      value: retries,
      display: formatNumber(retries),
      context: `${formatNumber(conflicts)} conflicts`,
      tooltip: "Retry attempts recorded on completed executions in the buffer. Retry policy belongs to the Windows service.",
    },
    {
      id: "delayed",
      label: "Delayed clinics",
      value: delayedClinics.length,
      display: formatNumber(delayedClinics.length),
      state: delayedClinics.length > 0 ? HEALTH.DEGRADED : HEALTH.HEALTHY,
      context: "no success in 10 minutes",
      tooltip: "Clinics whose last successful synchronization is older than the freshness threshold.",
    },
  ];

  const listFilters = [
    (execution) => !customerId || execution.customerId === customerId,
    (execution) => !filters.direction || execution.direction === filters.direction,
    (execution) => !filters.status || execution.status === filters.status,
    (execution) => !filters.entityType || (execution.entityResults ?? []).some((result) => result.entityType === filters.entityType),
    (execution) => !filters.errorCode || execution.errorCode === filters.errorCode,
    (execution) => !filters.batchId || (execution.batchIds ?? []).includes(filters.batchId),
    (execution) => execution.startedAt >= from && execution.startedAt <= to,
  ];

  const executions = queryList(snapshot.syncExecutions, {
    filters: listFilters,
    search: filters.search ?? "",
    searchFields: ["syncRunId", "tenantCode", "errorCode", "errorMessage", "correlationId", (execution) => (execution.batchIds ?? []).join(" ")],
    sort,
    sorters: {
      startedAt: "startedAt",
      durationMs: "durationMs",
      recordCount: "recordCount",
      status: "status",
      direction: "direction",
      failedCount: "failedCount",
      customerId: (execution) => snapshot.customers.find((customer) => customer.id === execution.customerId)?.name ?? "",
    },
    page,
    pageSize,
  });

  const facets = {
    directions: distribution(
      countBy(scopedExecutions, "direction"),
      (key) => SYNC_DIRECTION_LABEL[key] ?? key,
      (key) => DIRECTION_COLORS[key] ?? CHART_COLORS.slate,
    ),
    statuses: countBy(scopedExecutions, "status").map((entry) => ({ value: entry.key, label: SYNC_STATUS_LABEL[entry.key] ?? entry.key, count: entry.count })),
    errorCodes: countBy(scopedExecutions.filter((execution) => execution.errorCode), "errorCode").map((entry) => ({ value: entry.key, count: entry.count })),
    entities: SYNC_ENTITY_REGISTRY.map((entity) => ({ value: entity.key, label: entity.label })),
  };

  return {
    generatedAt: now,
    simulated: snapshot.simulated,
    range: { key: range.key, label: range.label, from, to, bucketMinutes },
    scope: { customerId, customerName: customerId ? snapshot.customers.find((customer) => customer.id === customerId)?.name ?? null : null },
    telemetry: telemetryBlock(snapshot, { realNow, staleAfterMs }),
    kpis,
    summary: { executionsTotal, successTotal, partialTotal, failedTotal, successRate, recordTotals, retries, conflicts },
    charts: {
      trend,
      directions: directionVolume,
      records: recordsChart,
      duration: durationSeries,
      entities: entityRows.slice(0, 10).map((row) => ({ key: row.key, label: row.label, count: row.total, color: CHART_COLORS.violet })),
    },
    entityRows,
    clinics,
    delayedClinics,
    running,
    executions,
    facets,
    clinicsForFilter: snapshot.customers.map((customer) => ({ id: customer.id, name: customer.name })),
  };
}

/** Related executions sharing a correlation ID or batch with the selected run. */
export function relatedSyncExecutions(snapshot, execution, limit = 6) {
  if (!execution) return [];
  return snapshot.syncExecutions
    .filter(
      (item) =>
        item.id !== execution.id &&
        (item.correlationId === execution.correlationId ||
          (item.batchIds ?? []).some((batch) => (execution.batchIds ?? []).includes(batch))),
    )
    .slice(0, limit);
}