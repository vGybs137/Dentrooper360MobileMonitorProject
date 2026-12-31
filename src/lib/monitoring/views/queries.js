import { CHART_COLORS } from "../../chart-theme.js";
import { formatNumber, formatPercent } from "../../format.js";
import {
  CONTENTION_TYPE_LABEL,
  DB_ENGINE,
  DB_ENGINE_LABEL,
  HEALTH,
  QUERY_CATEGORY_LABEL,
  getRange,
} from "../contracts.js";
import { percentileOf } from "../advanced/performance.js";
import { supportMatrix } from "./databases.js";
import { countBy, distribution, queryList, windowFor } from "./shared.js";

const CONTENTION_COLORS = {
  blocking: CHART_COLORS.amber,
  lock_wait: CHART_COLORS.cyan,
  deadlock: CHART_COLORS.red,
  long_transaction: CHART_COLORS.violet,
  pool_exhaustion: CHART_COLORS.red,
  timeout: CHART_COLORS.slate,
};

/**
 * Query performance, contention and efficiency.
 *
 * Normalized fingerprints only: no statement text, no parameters. Capability is
 * per engine, and a metric the engine cannot expose is listed as unsupported
 * rather than shown as zero.
 */
export function buildQueryPerformance(
  snapshot,
  { rangeKey, filters = {}, sort = { key: "totalDurationMs", dir: "desc" }, page = 1, pageSize = 12 } = {},
) {
  const range = getRange(rangeKey);
  const { from, to } = windowFor(range, snapshot.clock);
  const aggregates = (snapshot.queryAggregates ?? []).filter(
    (row) => (!filters.engine || row.engine === filters.engine) && (!filters.instanceId || row.instanceId === filters.instanceId),
  );
  const contention = (snapshot.contentionEvents ?? []).filter(
    (event) => event.occurredAt >= from && event.occurredAt <= to && (!filters.engine || event.engine === filters.engine),
  );

  const rows = queryList(aggregates, {
    filters: [
      filters.category ? (row) => row.category === filters.category : null,
      filters.slowOnly ? (row) => row.p95 > 500 : null,
      filters.failuresOnly ? (row) => row.failures > 0 : null,
    ].filter(Boolean),
    search: filters.search ?? "",
    searchFields: ["fingerprint", "operation", "table", "instanceName"],
    sort,
    sorters: {
      totalDurationMs: "totalDurationMs",
      executions: "executions",
      p95: "p95",
      failures: "failures",
      lastSeenAt: "lastSeenAt",
    },
    page,
    pageSize,
  });

  const executions = aggregates.reduce((sum, row) => sum + row.executions, 0);
  const totalDurationMs = aggregates.reduce((sum, row) => sum + row.totalDurationMs, 0);
  const failures = aggregates.reduce((sum, row) => sum + row.failures, 0);
  const timeouts = aggregates.reduce((sum, row) => sum + row.timeouts, 0);
  const slowest = [...aggregates].sort((a, b) => (b.p95 ?? 0) - (a.p95 ?? 0))[0] ?? null;
  const blockedMs = contention.reduce((sum, event) => sum + event.waitMs, 0);
  const failureRate = executions > 0 ? (failures / executions) * 100 : null;

  const engineRows = Object.values(DB_ENGINE).map((engine) => {
    const scoped = aggregates.filter((row) => row.engine === engine);
    const scopedContention = contention.filter((event) => event.engine === engine);
    return {
      engine,
      label: DB_ENGINE_LABEL[engine],
      queries: scoped.length,
      executions: scoped.reduce((sum, row) => sum + row.executions, 0),
      p95: scoped.length > 0 ? Math.round(percentileOf(scoped.map((row) => row.p95), 95) ?? 0) : null,
      contention: scopedContention.length,
      capability: supportMatrix(engine).filter((row) => row.available).length,
      totalCapability: supportMatrix(engine).length,
    };
  });

  const kpis = [
    { id: "executions", label: "Executions", value: executions, display: formatNumber(executions), context: `${aggregates.length} fingerprints`, tooltip: "Normalized query executions in the window." },
    { id: "total_time", label: "Total execution time", value: totalDurationMs, display: `${formatNumber(Math.round(totalDurationMs / 60_000))} min`, context: `${formatNumber(Math.round(totalDurationMs / Math.max(1, executions)))} ms average`, tooltip: "Sum of execution time across all normalized queries. The best signal of where time is spent." },
    { id: "p95", label: "Slowest P95", value: slowest?.p95 ?? null, display: slowest ? `${formatNumber(Math.round(slowest.p95))} ms` : "No samples", context: slowest?.operation ?? "No queries", state: (slowest?.p95 ?? 0) > 800 ? HEALTH.UNHEALTHY : (slowest?.p95 ?? 0) > 300 ? HEALTH.DEGRADED : HEALTH.HEALTHY, tooltip: "P95 of the slowest normalized query, from its own samples." },
    { id: "failures", label: "Failures", value: failures, display: formatNumber(failures), context: failureRate === null ? "No executions" : `${formatPercent(failureRate, 2)} of executions`, state: (failureRate ?? 0) > 2 ? HEALTH.UNHEALTHY : (failureRate ?? 0) > 0.5 ? HEALTH.DEGRADED : HEALTH.HEALTHY, tooltip: "Failed executions divided by all executions." },
    { id: "timeouts", label: "Timeouts", value: timeouts, display: formatNumber(timeouts), context: "Command timeouts", state: timeouts > 0 ? HEALTH.DEGRADED : HEALTH.HEALTHY, tooltip: "Executions that exceeded the configured command timeout." },
    { id: "contention", label: "Contention events", value: contention.length, display: formatNumber(contention.length), context: `${formatNumber(Math.round(blockedMs / 1_000))} s waiting`, state: contention.length > 4 ? HEALTH.UNHEALTHY : contention.length > 0 ? HEALTH.DEGRADED : HEALTH.HEALTHY, tooltip: "Blocking, lock waits, deadlocks, long transactions, pool exhaustion and timeouts observed in the window." },
  ];

  return {
    generatedAt: snapshot.clock,
    range: { key: range.key, label: range.label, from, to, bucketMinutes: range.bucketMinutes },
    kpis,
    summary: { executions, totalDurationMs, failures, timeouts, failureRate, contention: contention.length, blockedMs },
    queries: rows,
    engines: engineRows,
    contention: contention.slice(0, 40),
    charts: {
      topCost: [...aggregates]
        .sort((a, b) => b.totalDurationMs - a.totalDurationMs)
        .slice(0, 6)
        .map((row) => ({ key: `${row.instanceId}:${row.fingerprint}`, label: row.operation, count: Math.round(row.totalDurationMs / 1_000), color: CHART_COLORS.blue })),
      topP95: [...aggregates]
        .sort((a, b) => (b.p95 ?? 0) - (a.p95 ?? 0))
        .slice(0, 6)
        .map((row) => ({ key: `${row.instanceId}:${row.fingerprint}`, label: row.operation, count: Math.round(row.p95 ?? 0), color: CHART_COLORS.amber })),
      categoryMix: distribution(
        countBy(aggregates, (row) => row.category),
        (key) => QUERY_CATEGORY_LABEL[key] ?? key,
        (key) => (key === "read" ? CHART_COLORS.teal : key === "write" ? CHART_COLORS.blue : key === "batch" ? CHART_COLORS.violet : CHART_COLORS.slate),
      ),
      contentionMix: distribution(
        countBy(contention, (event) => event.type),
        (key) => CONTENTION_TYPE_LABEL[key] ?? key,
        (key) => CONTENTION_COLORS[key] ?? CHART_COLORS.slate,
      ),
    },
    efficiency: snapshot.dbEfficiency ?? [],
    capability: Object.values(DB_ENGINE).map((engine) => ({ engine, label: DB_ENGINE_LABEL[engine], rows: supportMatrix(engine) })),
    facets: {
      engines: Object.values(DB_ENGINE).map((engine) => ({ value: engine, label: DB_ENGINE_LABEL[engine] })),
      categories: Object.entries(QUERY_CATEGORY_LABEL).map(([value, label]) => ({ value, label })),
      instances: [...new Set((snapshot.queryAggregates ?? []).map((row) => row.instanceId))].map((id) => ({
        value: id,
        label: (snapshot.queryAggregates ?? []).find((row) => row.instanceId === id)?.instanceName ?? id,
      })),
    },
  };
}