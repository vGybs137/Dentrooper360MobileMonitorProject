import test from "node:test";
import assert from "node:assert/strict";
import { SimulationEngine } from "../engine.js";
import { buildOutbox } from "../views/outbox.js";
import { CORE_OUTBOX_STATUS, OUTBOX_STATUSES, REMOTE_OUTBOX_STATUS, outboxSupportsStatus } from "../contracts.js";

const NOW = 1_767_225_600_000;
const engine = new SimulationEngine({ now: NOW });
const snapshot = engine.getSnapshot();

test("the two outboxes keep their own status models", () => {
  assert.deepEqual([...OUTBOX_STATUSES.core].sort(), ["completed", "pending", "processing"]);
  assert.deepEqual([...OUTBOX_STATUSES.remote].sort(), ["completed", "conflict", "error", "pending", "processing"]);
  assert.equal(outboxSupportsStatus("core", "conflict"), false);
  assert.equal(outboxSupportsStatus("core", "error"), false);
  assert.equal(outboxSupportsStatus("remote", "conflict"), true);

  for (const row of snapshot.coreOutbox) {
    assert.ok(OUTBOX_STATUSES.core.includes(row.status), `core row used ${row.status}`);
  }
  for (const row of snapshot.remoteOutbox) {
    assert.ok(OUTBOX_STATUSES.remote.includes(row.status), `remote row used ${row.status}`);
  }
});

test("queue aggregates equal the sum of their clinics", () => {
  const data = buildOutbox(snapshot, { rangeKey: "24h", realNow: NOW });
  assert.equal(data.summary.remote.pending, data.byClinic.reduce((sum, clinic) => sum + clinic.remote, 0));
  assert.equal(data.summary.core.pending, data.byClinic.reduce((sum, clinic) => sum + clinic.core, 0));
  assert.equal(data.summary.combined.pending, data.summary.remote.pending + data.summary.core.pending);
});

test("a clinic scope only counts that clinic", () => {
  const scoped = buildOutbox(snapshot, { rangeKey: "24h", customerId: "cust_kaizen", realNow: NOW });
  assert.equal(scoped.byClinic.length, 1);
  assert.equal(scoped.summary.remote.pending, snapshot.queues.remote.byClinic.cust_kaizen.pending);
  assert.ok(scoped.tables.remote.items.every((row) => row.customerId === "cust_kaizen"));
});

test("row filters apply to each outbox separately", () => {
  const errors = buildOutbox(snapshot, { rangeKey: "24h", realNow: NOW, filters: { status: "error" }, pageSize: 5 });
  assert.ok(errors.tables.remote.total > 0);
  assert.ok(errors.tables.remote.items.every((row) => row.status === REMOTE_OUTBOX_STATUS.ERROR));

  const pending = buildOutbox(snapshot, { rangeKey: "24h", realNow: NOW, filters: { status: "pending" }, pageSize: 5 });
  assert.ok(pending.tables.core.total > 0);
  assert.ok(pending.tables.core.items.every((row) => row.status === CORE_OUTBOX_STATUS.PENDING));
});

test("row pagination returns distinct pages", () => {
  const first = buildOutbox(snapshot, { rangeKey: "24h", realNow: NOW, remotePage: 1, pageSize: 5 });
  const second = buildOutbox(snapshot, { rangeKey: "24h", realNow: NOW, remotePage: 2, pageSize: 5 });
  assert.notEqual(first.tables.remote.items[0].id, second.tables.remote.items[0].id);
  assert.equal(second.tables.remote.page, 2);
});

test("a stuck batch surfaces as processing past the threshold", () => {
  const local = new SimulationEngine({ now: NOW });
  local.triggerScenario("stuck_batch");
  const data = buildOutbox(local.getSnapshot(), { rangeKey: "24h", realNow: NOW });
  assert.ok(data.summary.combined.stuckCount > 0);
  assert.ok(data.stuck.length > 0);
  assert.ok(data.stuck.every((row) => row.status === "processing"));
});

test("queue totals grow when the service fleet stops draining", () => {
  const local = new SimulationEngine({ now: NOW });
  const before = local.getSnapshot().queues.remote.byClinic.cust_meridian.pending;
  local.triggerScenario("service_fleet_failure");
  for (let index = 0; index < 12; index += 1) local.tick();
  const after = local.getSnapshot().queues.remote.byClinic.cust_meridian.pending;
  assert.ok(after > before, `expected backlog to grow (${before} → ${after})`);
});

test("by-entity and by-operation splits add up to the pending total", () => {
  const data = buildOutbox(snapshot, { rangeKey: "24h", realNow: NOW });
  const entitySum = data.summary.remote.byEntity.reduce((sum, entry) => sum + entry.count, 0);
  const operationSum = data.summary.remote.byOperation.reduce((sum, entry) => sum + entry.count, 0);
  assert.ok(Math.abs(entitySum - data.summary.remote.pending) <= 2);
  assert.ok(Math.abs(operationSum - data.summary.remote.pending) <= 2);
});