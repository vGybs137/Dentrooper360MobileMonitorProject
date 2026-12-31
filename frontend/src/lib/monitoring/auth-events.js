import {
  AUTH_CATEGORY,
  AUTH_FAILURE_REASON,
  AUTH_RISK,
  AUTH_RISK_ORDER,
  SEVERITY,
  SEVERITY_ORDER,
  authEventDefinition,
  authEventLabel,
} from "./contracts.js";

/**
 * Authentication event classification.
 *
 * A single record is classified from the registry, which is the only place the
 * mapping lives. Failed events are *not* automatically critical: a rejected
 * password is routine, while token reuse is a credential-theft signal. The view
 * layer may escalate a record when context proves a burst, but the base
 * classification never changes.
 */
export const FAILURE_REASON_LABEL = {
  [AUTH_FAILURE_REASON.INVALID_CREDENTIALS]: "Invalid credentials",
  [AUTH_FAILURE_REASON.EXPIRED_TOKEN]: "Expired token",
  [AUTH_FAILURE_REASON.TOKEN_REUSE]: "Token reuse",
  [AUTH_FAILURE_REASON.MFA_FAILED]: "MFA challenge failed",
  [AUTH_FAILURE_REASON.DEVICE_NOT_REGISTERED]: "Device not registered",
  [AUTH_FAILURE_REASON.DEVICE_REVOKED]: "Device revoked",
  [AUTH_FAILURE_REASON.CLINIC_NOT_ENTITLED]: "Clinic not entitled",
  [AUTH_FAILURE_REASON.ACCOUNT_LOCKED]: "Account locked",
  [AUTH_FAILURE_REASON.LICENSE_INVALID]: "License invalid",
  [AUTH_FAILURE_REASON.RECOVERY_WINDOW_EXPIRED]: "Recovery window expired",
  [AUTH_FAILURE_REASON.RECOVERY_ALREADY_USED]: "Recovery code already used",
  [AUTH_FAILURE_REASON.SYNC_SCOPE_DENIED]: "Synchronization scope denied",
  [AUTH_FAILURE_REASON.NETWORK_REJECTED]: "Network rejected",
};

export function failureReasonLabel(reason) {
  if (!reason) return "—";
  return FAILURE_REASON_LABEL[reason] ?? reason;
}

/** Fallback classification for event types not yet in the registry. */
function classifyUnknown(eventType) {
  const name = String(eventType ?? "");
  if (/Reuse/i.test(name)) {
    return { severity: SEVERITY.CRITICAL, category: AUTH_CATEGORY.TOKEN, risk: AUTH_RISK.HIGH, securityRelevant: true };
  }
  if (/Denied|Forbidden/i.test(name)) {
    return { severity: SEVERITY.WARNING, category: AUTH_CATEGORY.AUTHORIZATION, risk: AUTH_RISK.MEDIUM, securityRelevant: true };
  }
  if (/Locked/i.test(name)) {
    return { severity: SEVERITY.WARNING, category: AUTH_CATEGORY.ACCOUNT, risk: AUTH_RISK.MEDIUM, securityRelevant: true };
  }
  if (/Failed/i.test(name)) {
    return { severity: SEVERITY.WARNING, category: AUTH_CATEGORY.UNKNOWN, risk: AUTH_RISK.LOW, securityRelevant: true };
  }
  return { severity: SEVERITY.INFORMATION, category: AUTH_CATEGORY.UNKNOWN, risk: AUTH_RISK.NONE, securityRelevant: false };
}

/** Base classification for an audit event type. Never throws on unknown types. */
export function classifyAuthEvent(eventType) {
  const definition = authEventDefinition(eventType);
  if (definition) {
    return {
      severity: definition.severity,
      category: definition.category,
      risk: definition.risk,
      securityRelevant: definition.securityRelevant,
      label: definition.label,
    };
  }
  return { ...classifyUnknown(eventType), label: authEventLabel(eventType) };
}

export function escalateSeverity(severity, steps = 1) {
  const order = Object.entries(SEVERITY_ORDER).sort((a, b) => a[1] - b[1]);
  const index = order.findIndex(([key]) => key === severity);
  const next = order[Math.min(order.length - 1, Math.max(0, index + steps))];
  return next ? next[0] : severity;
}

export function riskRank(risk) {
  return AUTH_RISK_ORDER[risk] ?? 0;
}

export function worstRisk(risks) {
  return risks.reduce((worst, risk) => (riskRank(risk) > riskRank(worst) ? risk : worst), AUTH_RISK.NONE);
}

export function isFailure(record) {
  return record?.succeeded === false;
}

export function isSecurityRelevant(record) {
  return Boolean(record?.derived?.securityRelevant);
}

/** Weighted count used to rank clinics: not every failure is equally interesting. */
const RISK_WEIGHT = { [AUTH_RISK.NONE]: 0, [AUTH_RISK.LOW]: 1, [AUTH_RISK.MEDIUM]: 3, [AUTH_RISK.HIGH]: 6 };

export function securityWeight(record) {
  return RISK_WEIGHT[record?.derived?.risk] ?? 0;
}

/** Turns a source audit row into the monitoring record used across the console. */
export function toAuditRecord(source) {
  const derived = classifyAuthEvent(source.eventType);
  return {
    id: source.id,
    eventType: source.eventType,
    occurredAt: source.occurredAt,
    providerId: source.providerId ?? null,
    accountId: source.accountId ?? null,
    customerId: source.customerId ?? null,
    fromCustomerId: source.fromCustomerId ?? null,
    toCustomerId: source.toCustomerId ?? null,
    deviceId: source.deviceId ?? null,
    sessionId: source.sessionId ?? null,
    succeeded: Boolean(source.succeeded),
    failureReason: source.failureReason ?? null,
    ipAddress: source.ipAddress ?? null,
    metadataJson: source.metadataJson ?? null,
    derived,
  };
}

/** Distinct provider IDs / accounts seen in a set of records (for filter facets). */
export function distinctValues(records, accessor) {
  const values = new Set();
  for (const record of records) {
    const value = accessor(record);
    if (value) values.add(value);
  }
  return [...values].sort();
}