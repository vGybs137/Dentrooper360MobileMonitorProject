import test from "node:test";
import assert from "node:assert/strict";
import { SimulationEngine, AUTH_BUFFER_LIMIT, EVENT_BUFFER_LIMIT, SYNC_BUFFER_LIMIT } from "../engine.js";
import { HEALTH, INCIDENT_STATUS } from "../contracts.js";

const NOW = 1_767_225_600_000;

test("a tick advances the simulated clock and emits a new snapshot", () => {
  const engine = new SimulationEngine({ now: NOW });
  const before = engine.getSnapshot();
  engine.tick();
  const after = engine.getSnapshot();
  assert.equal(after.clock, before.clock + 60_000);
  assert.ok(after.version > before.version);
  assert.notEqual(after, before);
});

test("snapshot identity is stable until something changes", () => {
  const engine = new SimulationEngine({ now: NOW });
  assert.equal(engine.getSnapshot(), engine.getSnapshot());
});

test("pausing freezes the simulated clock", () => {
  const engine = new SimulationEngine({ now: NOW });
  engine.pause();
  const clock = engine.getSnapshot().clock;
  engine.tick();
  assert.equal(engine.getSnapshot().clock, clock);
  assert.equal(engine.getSnapshot().paused, true);
  engine.resume();
  engine.tick();
  assert.equal(engine.getSnapshot().clock, clock + 60_000);
});

test("buffers stay bounded under sustained ticks", () => {
  const engine = new SimulationEngine({ now: NOW });
  for (let index = 0; index < 240; index += 1) engine.tick();
  const snapshot = engine.getSnapshot();
  assert.ok(snapshot.events.length <= EVENT_BUFFER_LIMIT);
  assert.ok(snapshot.authEvents.length <= AUTH_BUFFER_LIMIT);
  assert.ok(snapshot.syncExecutions.length <= SYNC_BUFFER_LIMIT);
});

test("subscribers are notified on every change", () => {
  const engine = new SimulationEngine({ now: NOW });
  let calls = 0;
  const unsubscribe = engine.subscribe(() => {
    calls += 1;
  });
  engine.tick();
  assert.equal(calls, 1);
  unsubscribe();
  engine.tick();
  assert.equal(calls, 1);
});

test("a scenario opens an incident for the affected component", () => {
  const engine = new SimulationEngine({ now: NOW });
  engine.triggerScenario("database_unreachable");
  const snapshot = engine.getSnapshot();
  const open = snapshot.incidents.filter((incident) => incident.status === INCIDENT_STATUS.OPEN);
  assert.ok(open.length > 0);
  assert.ok(open.some((incident) => incident.component === "remote_database"));
  assert.equal(snapshot.scenarioKey, "database_unreachable");
});

test("clearing a scenario restores the service fleet", () => {
  const engine = new SimulationEngine({ now: NOW });
  engine.triggerScenario("service_fleet_failure");
  assert.ok(engine.getSnapshot().services.some((service) => service.state === HEALTH.UNREACHABLE));
  engine.clearScenario();
  assert.ok(engine.getSnapshot().services.every((service) => service.state === HEALTH.HEALTHY));
});

test("reset rebuilds a clean estate with the same identifiers", () => {
  const engine = new SimulationEngine({ now: NOW });
  const customerIds = engine.getSnapshot().customers.map((customer) => customer.id);
  engine.triggerScenario("sync_backlog");
  engine.tick();
  engine.reset({ now: NOW });
  const snapshot = engine.getSnapshot();
  assert.deepEqual(snapshot.customers.map((customer) => customer.id), customerIds);
  assert.equal(snapshot.scenarioKey, null);
  assert.equal(snapshot.clock, NOW);
  assert.equal(snapshot.paused, false);
});