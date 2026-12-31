import test from "node:test";
import assert from "node:assert/strict";
import { SimulationEngine } from "../engine.js";
import { buildAuthSecurity, relatedAuthRecords } from "../views/auth.js";
import { classifyAuthEvent, escalateSeverity, failureReasonLabel, securityWeight } from "../auth-events.js";
import { AUTH_EVENT_TYPES, AUTH_RISK, AUDIT_DERIVED_FIELDS, AUDIT_SOURCE_FIELDS, SEVERITY } from "../contracts.js";

const NOW = 1_767_225_600_000;
const engine = new SimulationEngine({ now: NOW });
const snapshot = engine.getSnapshot();

test("the registry covers every supported audit event type", () => {
  assert.equal(AUTH_EVENT_TYPES.length, 21);
  for (const type of [
    "LoginSucceeded",
    "LoginFailed",
    "Logout",
    "RefreshSucceeded",
    "RefreshFailed",
    "RefreshReuseDetected",
    "PairFailed",
    "PairFirstClinic",
    "PairAdditionalClinic",
    "ClinicSwitchSucceeded",
    "ClinicSwitchFailed",
    "ClinicRemoved",
    "ClinicUnpairFailed",
    "AccountLocked",
    "MobileSyncDenied",
    "CoreSyncDenied",
    "CustomerVerifySucceeded",
    "CustomerVerifyFailed",
    "RegistrationRecoverySucceeded",
    "RegistrationRecoveryFailed",
    "RegistrationRecoveryReuseDetected",
  ]) {
    assert.ok(AUTH_EVENT_TYPES.includes(type), `missing ${type}`);
  }
});

test("failed logins are informational, token reuse is critical", () => {
  const login = classifyAuthEvent("LoginFailed");
  assert.equal(login.severity, SEVERITY.INFORMATION);
  assert.equal(login.securityRelevant, true);
  assert.equal(login.risk, AUTH_RISK.LOW);

  const reuse = classifyAuthEvent("RefreshReuseDetected");
  assert.equal(reuse.severity, SEVERITY.CRITICAL);
  assert.equal(reuse.risk, AUTH_RISK.HIGH);

  const denied = classifyAuthEvent("MobileSyncDenied");
  assert.equal(denied.severity, SEVERITY.WARNING);
  assert.equal(denied.risk, AUTH_RISK.MEDIUM);
});

test("unknown and future event types still classify", () => {
  assert.equal(classifyAuthEvent("AuthorizationDenied").risk, AUTH_RISK.MEDIUM);
  assert.equal(classifyAuthEvent("PermissionChanged").category, "unknown");
  assert.equal(classifyAuthEvent("SomethingReuseDetected").severity, SEVERITY.CRITICAL);
});

test("escalation moves one step and saturates at critical", () => {
  assert.equal(escalateSeverity(SEVERITY.INFORMATION, 1), SEVERITY.WARNING);
  assert.equal(escalateSeverity(SEVERITY.WARNING, 1), SEVERITY.ERROR);
  assert.equal(escalateSeverity(SEVERITY.CRITICAL, 1), SEVERITY.CRITICAL);
});

test("audit records keep every source column and add derived classification", () => {
  const record = snapshot.authEvents[0];
  for (const field of AUDIT_SOURCE_FIELDS) assert.ok(field in record, `missing source field ${field}`);
  for (const field of AUDIT_DERIVED_FIELDS) assert.ok(field in record.derived, `missing derived field ${field}`);
  assert.equal(typeof record.succeeded, "boolean");
  assert.ok(record.occurredAt <= NOW);
  assert.ok(securityWeight(record) >= 0);
  assert.notEqual(failureReasonLabel(record.failureReason), undefined);
});

test("the audit explorer filters by outcome, event type and clinic", () => {
  const all = buildAuthSecurity(snapshot, { rangeKey: "30d", realNow: NOW, pageSize: 10 });
  assert.ok(all.records.total > 0);
  assert.equal(all.records.items.length, Math.min(10, all.records.total));

  const failures = buildAuthSecurity(snapshot, { rangeKey: "30d", realNow: NOW, filters: { outcome: "failure" }, pageSize: 10 });
  assert.ok(failures.records.total > 0);
  assert.ok(failures.records.items.every((record) => record.succeeded === false));

  const byType = buildAuthSecurity(snapshot, { rangeKey: "30d", realNow: NOW, filters: { eventType: "LoginFailed" }, pageSize: 10 });
  assert.ok(byType.records.total > 0);
  assert.ok(byType.records.items.every((record) => record.eventType === "LoginFailed"));

  const scoped = buildAuthSecurity(snapshot, { rangeKey: "30d", customerId: "cust_northgate", realNow: NOW, pageSize: 10 });
  assert.ok(scoped.records.items.every((record) => record.customerId === "cust_northgate"));
});

test("the audit explorer sorts and paginates", () => {
  const ascending = buildAuthSecurity(snapshot, { rangeKey: "30d", realNow: NOW, sort: { key: "occurredAt", dir: "asc" }, pageSize: 10 });
  assert.ok(ascending.records.items[0].occurredAt <= ascending.records.items[1].occurredAt);

  const first = buildAuthSecurity(snapshot, { rangeKey: "30d", realNow: NOW, page: 1, pageSize: 10 });
  const second = buildAuthSecurity(snapshot, { rangeKey: "30d", realNow: NOW, page: 2, pageSize: 10 });
  assert.notEqual(first.records.items[0].id, second.records.items[0].id);
  assert.equal(second.records.page, 2);
});

test("security KPIs agree with the audit records they summarise", () => {
  const data = buildAuthSecurity(snapshot, { rangeKey: "30d", realNow: NOW, pageSize: 10 });
  const loginKpi = data.kpis.find((kpi) => kpi.id === "login_failure");
  const loginFailures = data.facets.eventTypes.find((entry) => entry.value === "LoginFailed")?.count ?? 0;
  assert.equal(loginKpi.value, loginFailures);
  assert.equal(data.summary.total, data.records.total);
});

test("related records share a device, account or session", () => {
  const record = snapshot.authEvents[0];
  const related = relatedAuthRecords(snapshot, record, 5);
  assert.ok(related.length <= 5);
  assert.ok(related.every((item) => item.id !== record.id));
});