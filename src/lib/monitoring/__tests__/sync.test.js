import test from "node:test";
import assert from "node:assert/strict";
import { SimulationEngine } from "../engine.js";
import { buildSync, relatedSyncExecutions } from "../views/sync.js";
import { SYNC_DIRECTION_LABEL } from "../contracts.js";

const NOW = 1_767_225_600_000;
const engine = new SimulationEngine({ now: NOW });
const snapshot = engine.getSnapshot();

test("synchronization exposes every required KPI", () => {
  const data = buildSync(snapshot, { rangeKey: "24h", realNow: NOW });
  const ids = data.kpis.map((kpi) => kpi.id);
  for (const required of [
    "executions_total",
    "success",
    "partial",
    "failed",
    "running",
    "success_rate",
    "avg_duration",
    "p50",
    "p95",
    "records_created",
    "records_deleted",
    "throughput",
    "retries",
    "delayed",
  ]) {
    assert.ok(ids.includes(required), `missing KPI ${required}`);
  }
});

test("execution totals add up and the success rate matches them", () => {
  const data = buildSync(snapshot, { rangeKey: "24h", realNow: NOW });
  assert.equal(data.summary.executionsTotal, data.summary.successTotal + data.summary.partialTotal + data.summary.failedTotal);
  const rate = data.kpis.find((kpi) => kpi.id === "success_rate");
  assert.ok(Math.abs(rate.value - data.summary.successRate) < 0.05);
});

test("direction volume reconciles with the execution trend", () => {
  const data = buildSync(snapshot, { rangeKey: "6h", realNow: NOW });
  const directionTotal = data.charts.directions.reduce(
    (sum, point) => sum + point.core_push + point.core_pull + point.mobile_push + point.mobile_pull + point.core_ack,
    0,
  );
  const trendTotal = data.charts.trend.reduce((sum, point) => sum + point.success + point.partial + point.failed, 0);
  assert.ok(Math.abs(directionTotal - trendTotal) <= data.charts.trend.length * 3);
  assert.ok(Object.keys(SYNC_DIRECTION_LABEL).length === 5);
});

test("history filters by status, direction and entity type", () => {
  const failed = buildSync(snapshot, { rangeKey: "30d", realNow: NOW, filters: { status: "failed" }, pageSize: 20 });
  assert.ok(failed.executions.total > 0);
  assert.ok(failed.executions.items.every((execution) => execution.status === "failed"));

  const corePush = buildSync(snapshot, { rangeKey: "30d", realNow: NOW, filters: { direction: "core_push" }, pageSize: 20 });
  assert.ok(corePush.executions.items.every((execution) => execution.direction === "core_push"));

  const patients = buildSync(snapshot, { rangeKey: "30d", realNow: NOW, filters: { entityType: "patients" }, pageSize: 20 });
  assert.ok(patients.executions.total > 0);
  assert.ok(patients.executions.items.every((execution) => execution.entityResults.some((result) => result.entityType === "patients")));
});

test("history sorts by duration and paginates", () => {
  const ascending = buildSync(snapshot, { rangeKey: "30d", realNow: NOW, sort: { key: "durationMs", dir: "asc" }, pageSize: 10 });
  const durations = ascending.executions.items.map((execution) => execution.durationMs ?? Number.MAX_SAFE_INTEGER);
  assert.deepEqual(durations, [...durations].sort((a, b) => a - b));

  const first = buildSync(snapshot, { rangeKey: "30d", realNow: NOW, page: 1, pageSize: 10 });
  const second = buildSync(snapshot, { rangeKey: "30d", realNow: NOW, page: 2, pageSize: 10 });
  assert.notEqual(first.executions.items[0].id, second.executions.items[0].id);
});

test("a clinic with an old last success is reported as delayed", () => {
  const local = new SimulationEngine({ now: NOW });
  local.triggerScenario("delayed_sync");
  const data = buildSync(local.getSnapshot(), { rangeKey: "1h", realNow: NOW });
  const clinic = data.clinics.find((item) => item.id === "cust_riverbend");
  assert.equal(clinic.delayed, true);
  assert.ok(data.delayedClinics.some((item) => item.id === "cust_riverbend"));
});

test("clinic scope narrows the execution history", () => {
  const scoped = buildSync(snapshot, { rangeKey: "30d", customerId: "cust_kaizen", realNow: NOW, pageSize: 20 });
  assert.ok(scoped.executions.items.every((execution) => execution.customerId === "cust_kaizen"));
  assert.equal(scoped.clinics.length, 1);
});

test("related executions share a correlation ID or a batch", () => {
  const execution = snapshot.syncExecutions.find((item) => item.batchIds.length > 0);
  const related = relatedSyncExecutions(snapshot, execution, 4);
  assert.ok(related.length <= 4);
  assert.ok(
    related.every(
      (item) =>
        item.id !== execution.id &&
        (item.correlationId === execution.correlationId || item.batchIds.some((batch) => execution.batchIds.includes(batch))),
    ),
  );
});