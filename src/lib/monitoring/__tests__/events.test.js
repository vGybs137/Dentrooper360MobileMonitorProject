import test from "node:test";
import assert from "node:assert/strict";
import { SimulationEngine, AUTH_BUFFER_LIMIT, EVENT_BUFFER_LIMIT, OUTBOX_ROW_LIMIT, SYNC_BUFFER_LIMIT } from "../engine.js";
import { buildLiveEvents, relatedEvents } from "../views/events.js";
import { SEVERITY } from "../contracts.js";

const NOW = 1_767_225_600_000;
const engine = new SimulationEngine({ now: NOW });
const snapshot = engine.getSnapshot();

test("every buffer stays bounded under sustained ticks", () => {
  const local = new SimulationEngine({ now: NOW });
  for (let index = 0; index < 120; index += 1) local.tick();
  const state = local.getSnapshot();
  assert.ok(state.events.length <= EVENT_BUFFER_LIMIT);
  assert.ok(state.authEvents.length <= AUTH_BUFFER_LIMIT);
  assert.ok(state.syncExecutions.length <= SYNC_BUFFER_LIMIT);
  assert.ok(state.remoteOutbox.length <= OUTBOX_ROW_LIMIT);
  assert.ok(state.coreOutbox.length <= OUTBOX_ROW_LIMIT);
});

test("severity, source and clinic filters compose", () => {
  const local = new SimulationEngine({ now: NOW });
  local.pushEvent({ component: "backend_api", severity: SEVERITY.ERROR, eventType: "api.error", message: "boom", customerId: "cust_northgate" });
  local.emit();
  const data = buildLiveEvents(local.getSnapshot(), {
    filters: { severities: [SEVERITY.ERROR], sources: ["backend_api"], customerId: "cust_northgate" },
    pageSize: 50,
    realNow: NOW,
  });
  assert.ok(data.events.items.length >= 1);
  assert.ok(data.events.items.every((event) => event.severity === SEVERITY.ERROR));
  assert.ok(data.events.items.every((event) => event.component === "backend_api"));
  assert.ok(data.events.items.every((event) => event.customerId === "cust_northgate"));
});

test("search matches messages, codes and correlation IDs", () => {
  const local = new SimulationEngine({ now: NOW });
  const event = local.pushEvent({ component: "sync_engine", severity: SEVERITY.WARNING, eventType: "sync.failure", message: "Unique marker text" });
  local.emit();
  const byMessage = buildLiveEvents(local.getSnapshot(), { filters: { search: "Unique marker" }, pageSize: 10, realNow: NOW });
  assert.ok(byMessage.events.items.some((item) => item.id === event.id));

  const byCorrelation = buildLiveEvents(local.getSnapshot(), { filters: { search: event.correlationId }, pageSize: 10, realNow: NOW });
  assert.ok(byCorrelation.events.items.some((item) => item.id === event.id));
});

test("the feed paginates without duplicating rows", () => {
  const first = buildLiveEvents(snapshot, { page: 1, pageSize: 20, realNow: NOW });
  const second = buildLiveEvents(snapshot, { page: 2, pageSize: 20, realNow: NOW });
  assert.equal(first.events.items.length, 20);
  assert.notEqual(first.events.items[0].id, second.events.items[0].id);
  assert.equal(second.events.page, 2);
});

test("events that share a correlation ID are grouped", () => {
  const local = new SimulationEngine({ now: NOW });
  for (let index = 0; index < 40; index += 1) local.tick();
  const data = buildLiveEvents(local.getSnapshot(), { pageSize: 200, realNow: NOW });
  assert.ok(data.correlations.length > 0, "expected at least one correlated group");
  const group = data.correlations[0];
  assert.ok(group.count > 1);
  assert.ok(group.events.every((event) => event.correlationId === group.id));
});

test("correlated events can be resolved from a selected event", () => {
  const local = new SimulationEngine({ now: NOW });
  for (let index = 0; index < 20; index += 1) local.tick();
  const state = local.getSnapshot();
  const grouped = state.events.find((event) => state.events.filter((other) => other.correlationId === event.correlationId).length > 1);
  if (!grouped) return;
  const related = relatedEvents(state, grouped);
  assert.ok(related.length >= 1);
  assert.ok(related.every((event) => event.correlationId === grouped.correlationId && event.id !== grouped.id));
});

test("the view model is a pure function of the snapshot", () => {
  const first = buildLiveEvents(snapshot, { pageSize: 10, realNow: NOW });
  const second = buildLiveEvents(snapshot, { pageSize: 10, realNow: NOW });
  assert.deepEqual(
    first.events.items.map((event) => event.id),
    second.events.items.map((event) => event.id),
  );
});