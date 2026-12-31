/**
 * Dentrooper 360 monitoring contracts.
 *
 * These are the strongly typed, framework-agnostic definitions every data source
 * (mock simulation today, production telemetry API later) must satisfy. Types are
 * expressed as JSDoc typedefs so the contracts are checked by editors and testable
 * in plain Node, while remaining a single source of truth for the UI.
 *
 * Privacy: monitoring records never carry patient data, credentials, tokens or raw
 * request/sync payloads. Identifiers are synthetic (cust_*, dev_*, svc_*, evt_*).
 */

/** @typedef {"healthy"|"degraded"|"unhealthy"|"unreachable"|"unknown"} HealthState */
/** @typedef {"debug"|"information"|"warning"|"error"|"critical"} Severity */

export const HEALTH = {
  HEALTHY: "healthy",
  DEGRADED: "degraded",
  UNHEALTHY: "unhealthy",
  UNREACHABLE: "unreachable",
  UNKNOWN: "unknown",
};

export const SEVERITY = {
  DEBUG: "debug",
  INFORMATION: "information",
  WARNING: "warning",
  ERROR: "error",
  CRITICAL: "critical",
};

/** Health states ordered from best to worst (used for roll-ups). */
export const HEALTH_ORDER = [HEALTH.HEALTHY, HEALTH.DEGRADED, HEALTH.UNHEALTHY, HEALTH.UNREACHABLE, HEALTH.UNKNOWN];

export const SEVERITY_ORDER = {
  [SEVERITY.DEBUG]: 0,
  [SEVERITY.INFORMATION]: 1,
  [SEVERITY.WARNING]: 2,
  [SEVERITY.ERROR]: 3,
  [SEVERITY.CRITICAL]: 4,
};

export const HEALTH_LABEL = {
  [HEALTH.HEALTHY]: "Healthy",
  [HEALTH.DEGRADED]: "Degraded",
  [HEALTH.UNHEALTHY]: "Unhealthy",
  [HEALTH.UNREACHABLE]: "Unreachable",
  [HEALTH.UNKNOWN]: "Unknown",
};

export const HEALTH_DESCRIPTION = {
  [HEALTH.HEALTHY]: "All signals inside expected thresholds and telemetry is fresh.",
  [HEALTH.DEGRADED]: "Service is responding but one or more signals breach warning thresholds.",
  [HEALTH.UNHEALTHY]: "Service is failing or erroring above the critical threshold.",
  [HEALTH.UNREACHABLE]: "No response from the component. Telemetry may be stale or absent.",
  [HEALTH.UNKNOWN]: "No telemetry received, or telemetry is too old to classify. Never treated as healthy.",
};

export const SEVERITY_LABEL = {
  [SEVERITY.DEBUG]: "Debug",
  [SEVERITY.INFORMATION]: "Information",
  [SEVERITY.WARNING]: "Warning",
  [SEVERITY.ERROR]: "Error",
  [SEVERITY.CRITICAL]: "Critical",
};

/** Monitored components of the Dentrooper 360 ecosystem. */
export const COMPONENT = {
  BACKEND_API: "backend_api",
  REMOTE_DATABASE: "remote_database",
  SYNC_ENGINE: "sync_engine",
  WINDOWS_SERVICE: "windows_service",
  MOBILE_APP: "mobile_app",
  AUTH_SERVICE: "auth_service",
  OUTBOX_QUEUE: "outbox_queue",
};

export const COMPONENT_LABEL = {
  [COMPONENT.BACKEND_API]: "Backend API",
  [COMPONENT.REMOTE_DATABASE]: "Remote database",
  [COMPONENT.SYNC_ENGINE]: "Sync engine",
  [COMPONENT.WINDOWS_SERVICE]: "Windows services",
  [COMPONENT.MOBILE_APP]: "Mobile application",
  [COMPONENT.AUTH_SERVICE]: "Authentication",
  [COMPONENT.OUTBOX_QUEUE]: "Outbox queues",
};

export const EVENT_TYPE = {
  API_REQUEST: "api.request",
  API_ERROR: "api.error",
  DB_QUERY: "database.query",
  SYNC_RUN: "sync.execution",
  SYNC_FAILURE: "sync.failure",
  AUTH_EVENT: "auth.event",
  SERVICE_HEARTBEAT: "service.heartbeat",
  SERVICE_UNAVAILABLE: "service.unavailable",
  SERVICE_RESTART: "service.restart",
  LICENSE_FAILURE: "service.license",
  OUTBOX_BACKLOG: "outbox.backlog",
  OUTBOX_STUCK: "outbox.stuck",
  INCIDENT_DETECTED: "incident.detected",
  INCIDENT_RESOLVED: "incident.resolved",
  API_RATE_LIMITED: "api.rate_limited",
  BACKEND_RESTART: "backend.restart",
  DB_DEADLOCK: "database.deadlock",
  DB_MIGRATION: "database.migration",
  MOBILE_ERROR: "mobile.error",
  MOBILE_STARTUP: "mobile.startup",
  MOBILE_NETWORK: "mobile.network",
  DEVICE_LOCKED: "device.locked",
  LICENSE_VALIDATION: "license.validation",
  TELEMETRY_MISSING: "telemetry.missing",
};

export const INCIDENT_STATUS = { OPEN: "open", RESOLVED: "resolved" };

export const EVENT_SCHEMA_VERSION = "1.0";

/** Selectable dashboard time ranges. Bucket sizes keep every series under ~120 points. */
export const TIME_RANGES = [
  { key: "1h", label: "1h", minutes: 60, bucketMinutes: 1 },
  { key: "6h", label: "6h", minutes: 360, bucketMinutes: 5 },
  { key: "24h", label: "24h", minutes: 1440, bucketMinutes: 15 },
  { key: "7d", label: "7d", minutes: 10080, bucketMinutes: 120 },
  { key: "30d", label: "30d", minutes: 43200, bucketMinutes: 360 },
];

export const DEFAULT_RANGE = "24h";

export function getRange(key) {
  return TIME_RANGES.find((range) => range.key === key) ?? TIME_RANGES[2];
}

// ---------------------------------------------------------------------------
// Authentication audit
// ---------------------------------------------------------------------------

/** Audit outcome, mirroring the append-only source table's `Succeeded` column. */
export const AUTH_OUTCOME = { SUCCESS: "success", FAILURE: "failure" };

/**
 * Audit event categories. Role, permission and generic authorization categories
 * are already modelled so future audit events need only a registry entry.
 */
export const AUTH_CATEGORY = {
  SESSION: "session",
  TOKEN: "token",
  PAIRING: "pairing",
  CLINIC_SWITCH: "clinic_switch",
  ACCOUNT: "account",
  AUTHORIZATION: "authorization",
  VERIFICATION: "verification",
  RECOVERY: "recovery",
  ROLE: "role",
  PERMISSION: "permission",
  UNKNOWN: "unknown",
};

export const AUTH_CATEGORY_LABEL = {
  [AUTH_CATEGORY.SESSION]: "Session",
  [AUTH_CATEGORY.TOKEN]: "Token",
  [AUTH_CATEGORY.PAIRING]: "Device pairing",
  [AUTH_CATEGORY.CLINIC_SWITCH]: "Clinic context",
  [AUTH_CATEGORY.ACCOUNT]: "Account",
  [AUTH_CATEGORY.AUTHORIZATION]: "Authorization",
  [AUTH_CATEGORY.VERIFICATION]: "Customer verification",
  [AUTH_CATEGORY.RECOVERY]: "Registration recovery",
  [AUTH_CATEGORY.ROLE]: "Role change",
  [AUTH_CATEGORY.PERMISSION]: "Permission change",
  [AUTH_CATEGORY.UNKNOWN]: "Unclassified",
};

/** Ordered risk levels used to rank clinics by security activity. */
export const AUTH_RISK = { NONE: "none", LOW: "low", MEDIUM: "medium", HIGH: "high" };
export const AUTH_RISK_ORDER = { [AUTH_RISK.NONE]: 0, [AUTH_RISK.LOW]: 1, [AUTH_RISK.MEDIUM]: 2, [AUTH_RISK.HIGH]: 3 };

/**
 * The authentication event registry.
 *
 * `severity` is the *base* classification of a single record. Failure is not
 * automatically a security incident: a rejected password is routine noise, while
 * a token reuse detection is a credential-theft signal. Aggregate detection
 * (bursts, lockout waves) is applied on top by the view layer.
 */
export const AUTH_EVENT_REGISTRY = [
  { type: "LoginSucceeded", label: "Login succeeded", category: AUTH_CATEGORY.SESSION, outcome: "success", severity: SEVERITY.DEBUG, risk: AUTH_RISK.NONE, securityRelevant: false },
  { type: "LoginFailed", label: "Login failed", category: AUTH_CATEGORY.SESSION, outcome: "failure", severity: SEVERITY.INFORMATION, risk: AUTH_RISK.LOW, securityRelevant: true },
  { type: "Logout", label: "Logout", category: AUTH_CATEGORY.SESSION, outcome: "success", severity: SEVERITY.DEBUG, risk: AUTH_RISK.NONE, securityRelevant: false },
  { type: "RefreshSucceeded", label: "Token refresh succeeded", category: AUTH_CATEGORY.TOKEN, outcome: "success", severity: SEVERITY.DEBUG, risk: AUTH_RISK.NONE, securityRelevant: false },
  { type: "RefreshFailed", label: "Token refresh failed", category: AUTH_CATEGORY.TOKEN, outcome: "failure", severity: SEVERITY.WARNING, risk: AUTH_RISK.LOW, securityRelevant: true },
  { type: "RefreshReuseDetected", label: "Refresh token reuse detected", category: AUTH_CATEGORY.TOKEN, outcome: "failure", severity: SEVERITY.CRITICAL, risk: AUTH_RISK.HIGH, securityRelevant: true },
  { type: "PairFailed", label: "Device pairing failed", category: AUTH_CATEGORY.PAIRING, outcome: "failure", severity: SEVERITY.WARNING, risk: AUTH_RISK.LOW, securityRelevant: true },
  { type: "PairFirstClinic", label: "Device paired to first clinic", category: AUTH_CATEGORY.PAIRING, outcome: "success", severity: SEVERITY.INFORMATION, risk: AUTH_RISK.NONE, securityRelevant: false },
  { type: "PairAdditionalClinic", label: "Device paired to additional clinic", category: AUTH_CATEGORY.PAIRING, outcome: "success", severity: SEVERITY.INFORMATION, risk: AUTH_RISK.LOW, securityRelevant: false },
  { type: "ClinicSwitchSucceeded", label: "Clinic switch succeeded", category: AUTH_CATEGORY.CLINIC_SWITCH, outcome: "success", severity: SEVERITY.DEBUG, risk: AUTH_RISK.NONE, securityRelevant: false },
  { type: "ClinicSwitchFailed", label: "Clinic switch failed", category: AUTH_CATEGORY.CLINIC_SWITCH, outcome: "failure", severity: SEVERITY.WARNING, risk: AUTH_RISK.LOW, securityRelevant: true },
  { type: "ClinicRemoved", label: "Clinic removed from device", category: AUTH_CATEGORY.CLINIC_SWITCH, outcome: "success", severity: SEVERITY.INFORMATION, risk: AUTH_RISK.NONE, securityRelevant: false },
  { type: "ClinicUnpairFailed", label: "Clinic unpair failed", category: AUTH_CATEGORY.CLINIC_SWITCH, outcome: "failure", severity: SEVERITY.WARNING, risk: AUTH_RISK.LOW, securityRelevant: true },
  { type: "AccountLocked", label: "Account locked", category: AUTH_CATEGORY.ACCOUNT, outcome: "failure", severity: SEVERITY.WARNING, risk: AUTH_RISK.MEDIUM, securityRelevant: true },
  { type: "MobileSyncDenied", label: "Mobile synchronization denied", category: AUTH_CATEGORY.AUTHORIZATION, outcome: "failure", severity: SEVERITY.WARNING, risk: AUTH_RISK.MEDIUM, securityRelevant: true },
  { type: "CoreSyncDenied", label: "Core synchronization denied", category: AUTH_CATEGORY.AUTHORIZATION, outcome: "failure", severity: SEVERITY.WARNING, risk: AUTH_RISK.MEDIUM, securityRelevant: true },
  { type: "CustomerVerifySucceeded", label: "Customer verification succeeded", category: AUTH_CATEGORY.VERIFICATION, outcome: "success", severity: SEVERITY.DEBUG, risk: AUTH_RISK.NONE, securityRelevant: false },
  { type: "CustomerVerifyFailed", label: "Customer verification failed", category: AUTH_CATEGORY.VERIFICATION, outcome: "failure", severity: SEVERITY.INFORMATION, risk: AUTH_RISK.LOW, securityRelevant: true },
  { type: "RegistrationRecoverySucceeded", label: "Registration recovery succeeded", category: AUTH_CATEGORY.RECOVERY, outcome: "success", severity: SEVERITY.INFORMATION, risk: AUTH_RISK.LOW, securityRelevant: false },
  { type: "RegistrationRecoveryFailed", label: "Registration recovery failed", category: AUTH_CATEGORY.RECOVERY, outcome: "failure", severity: SEVERITY.WARNING, risk: AUTH_RISK.MEDIUM, securityRelevant: true },
  { type: "RegistrationRecoveryReuseDetected", label: "Registration recovery reuse detected", category: AUTH_CATEGORY.RECOVERY, outcome: "failure", severity: SEVERITY.CRITICAL, risk: AUTH_RISK.HIGH, securityRelevant: true },
];

/** Reserved for later phases — listed so the registry shape does not change. */
export const AUTH_RESERVED_EVENT_TYPES = ["RoleChanged", "PermissionChanged", "AuthorizationDenied"];

export const AUTH_EVENT_TYPES = AUTH_EVENT_REGISTRY.map((entry) => entry.type);

const AUTH_REGISTRY_BY_TYPE = Object.fromEntries(AUTH_EVENT_REGISTRY.map((entry) => [entry.type, entry]));

export function authEventDefinition(eventType) {
  return AUTH_REGISTRY_BY_TYPE[eventType] ?? null;
}

export function authEventLabel(eventType) {
  return AUTH_REGISTRY_BY_TYPE[eventType]?.label ?? eventType ?? "Unknown event";
}

/** Failure reasons recorded by the source audit table (never free text). */
export const AUTH_FAILURE_REASON = {
  INVALID_CREDENTIALS: "invalid_credentials",
  EXPIRED_TOKEN: "expired_token",
  TOKEN_REUSE: "token_reuse",
  MFA_FAILED: "mfa_failed",
  DEVICE_NOT_REGISTERED: "device_not_registered",
  DEVICE_REVOKED: "device_revoked",
  CLINIC_NOT_ENTITLED: "clinic_not_entitled",
  ACCOUNT_LOCKED: "account_locked",
  LICENSE_INVALID: "license_invalid",
  RECOVERY_WINDOW_EXPIRED: "recovery_window_expired",
  RECOVERY_ALREADY_USED: "recovery_already_used",
  SYNC_SCOPE_DENIED: "sync_scope_denied",
  NETWORK_REJECTED: "network_rejected",
};

/** The original append-only audit columns, in source order. */
export const AUDIT_SOURCE_FIELDS = [
  "id",
  "eventType",
  "occurredAt",
  "providerId",
  "accountId",
  "customerId",
  "fromCustomerId",
  "toCustomerId",
  "deviceId",
  "sessionId",
  "succeeded",
  "failureReason",
  "ipAddress",
  "metadataJson",
];

/** Monitoring-only fields added on top of the audit row (never written back). */
export const AUDIT_DERIVED_FIELDS = ["severity", "category", "risk", "securityRelevant", "label"];

// ---------------------------------------------------------------------------
// Synchronization
// ---------------------------------------------------------------------------

export const SYNC_DIRECTION = {
  CORE_PUSH: "core_push",
  CORE_PULL: "core_pull",
  MOBILE_PUSH: "mobile_push",
  MOBILE_PULL: "mobile_pull",
  CORE_ACK: "core_ack",
};

export const SYNC_DIRECTION_LABEL = {
  [SYNC_DIRECTION.CORE_PUSH]: "Core push",
  [SYNC_DIRECTION.CORE_PULL]: "Core pull",
  [SYNC_DIRECTION.MOBILE_PUSH]: "Mobile push",
  [SYNC_DIRECTION.MOBILE_PULL]: "Mobile pull",
  [SYNC_DIRECTION.CORE_ACK]: "Core acknowledgement",
};

export const SYNC_DIRECTION_DESCRIPTION = {
  [SYNC_DIRECTION.CORE_PUSH]: "Core database to remote mobile database",
  [SYNC_DIRECTION.CORE_PULL]: "Remote mobile database to Core system",
  [SYNC_DIRECTION.MOBILE_PUSH]: "Local mobile database to remote mobile database",
  [SYNC_DIRECTION.MOBILE_PULL]: "Remote mobile database to local mobile database",
  [SYNC_DIRECTION.CORE_ACK]: "Acknowledgement of processed Core results",
};

export const SYNC_DIRECTIONS = Object.values(SYNC_DIRECTION);

export const SYNC_STATUS = {
  SUCCESS: "success",
  PARTIAL: "partial",
  FAILED: "failed",
  RUNNING: "running",
};

export const SYNC_STATUS_LABEL = {
  [SYNC_STATUS.SUCCESS]: "Succeeded",
  [SYNC_STATUS.PARTIAL]: "Partially succeeded",
  [SYNC_STATUS.FAILED]: "Failed",
  [SYNC_STATUS.RUNNING]: "Running",
};

export const SYNC_STATUSES = Object.values(SYNC_STATUS);

/** Entity categories carried by the synchronization engine. Extensible registry. */
export const SYNC_ENTITY_REGISTRY = [
  { key: "appointments", label: "Appointments", coreTable: "Appointments", weight: 22 },
  { key: "appointment_types", label: "Appointment Types", coreTable: "AppointmentTypes", weight: 4 },
  { key: "patients", label: "Patients", coreTable: "Patients", weight: 16 },
  { key: "persons", label: "Persons", coreTable: "Persons", weight: 11 },
  { key: "providers", label: "Providers", coreTable: "Providers", weight: 5 },
  { key: "provider_working_hours", label: "Provider Working Hours", coreTable: "ProviderWorkingHours", weight: 4 },
  { key: "locations", label: "Locations", coreTable: "Locations", weight: 3 },
  { key: "payments", label: "Payments", coreTable: "Payments", weight: 9 },
  { key: "payment_methods", label: "Payment Methods", coreTable: "PaymentMethods", weight: 2 },
  { key: "payment_types", label: "Payment Types", coreTable: "PaymentTypes", weight: 2 },
  { key: "services", label: "Services", coreTable: "Services", weight: 5 },
  { key: "service_statuses", label: "Service Statuses", coreTable: "ServiceStatuses", weight: 3 },
  { key: "recalls", label: "Recalls", coreTable: "Recalls", weight: 6 },
  { key: "currencies", label: "Currencies", coreTable: "Currencies", weight: 1 },
  { key: "blood_types", label: "Blood Types", coreTable: "BloodTypes", weight: 1 },
  { key: "genders", label: "Genders", coreTable: "Genders", weight: 1 },
  { key: "titles", label: "Titles", coreTable: "Titles", weight: 1 },
];

export const SYNC_ENTITIES = SYNC_ENTITY_REGISTRY.map((entry) => entry.key);

export function entityLabel(key) {
  return SYNC_ENTITY_REGISTRY.find((entry) => entry.key === key)?.label ?? key ?? "—";
}

/** Which fields a Windows service already reports, and which are extensions. */
export const SYNC_RUN_SOURCE_FIELDS = [
  "status",
  "customerId",
  "tenantCode",
  "syncRunId",
  "startedAt",
  "completedAt",
  "errorMessage",
  "createdCount",
  "updatedCount",
  "deletedCount",
  "failedCount",
];

export const SYNC_RUN_EXTENSION_FIELDS = ["direction", "batchIds", "entityResults", "retryCount", "conflictCount", "correlationId"];

export const TELEMETRY_SOURCE = { SOURCE: "source", EXTENSION: "extension", DERIVED: "derived" };

// ---------------------------------------------------------------------------
// Outbox queues
// ---------------------------------------------------------------------------

export const OUTBOX_KIND = { REMOTE: "remote", CORE: "core" };

export const OUTBOX_KIND_LABEL = {
  [OUTBOX_KIND.REMOTE]: "Remote mobile outbox",
  [OUTBOX_KIND.CORE]: "Core database outbox",
};

export const REMOTE_OUTBOX_STATUS = {
  PENDING: "pending",
  PROCESSING: "processing",
  COMPLETED: "completed",
  CONFLICT: "conflict",
  ERROR: "error",
};

export const CORE_OUTBOX_STATUS = {
  PENDING: "pending",
  PROCESSING: "processing",
  COMPLETED: "completed",
};

/**
 * The two outboxes have different status models. The Core outbox has no
 * conflict or error status: a Core failure is reported as a pending record with
 * an error message, so nothing is ever assigned a status it does not support.
 */
export const OUTBOX_STATUSES = {
  [OUTBOX_KIND.REMOTE]: Object.values(REMOTE_OUTBOX_STATUS),
  [OUTBOX_KIND.CORE]: Object.values(CORE_OUTBOX_STATUS),
};

export const OUTBOX_TERMINAL_STATUSES = {
  [OUTBOX_KIND.REMOTE]: [REMOTE_OUTBOX_STATUS.COMPLETED],
  [OUTBOX_KIND.CORE]: [CORE_OUTBOX_STATUS.COMPLETED],
};

export const OUTBOX_STATUS_LABEL = {
  pending: "Pending",
  processing: "Processing",
  completed: "Completed",
  conflict: "Conflict",
  error: "Error",
};

export const OUTBOX_OPERATION = { CREATE: "create", UPDATE: "update", DELETE: "delete" };
export const OUTBOX_OPERATIONS = Object.values(OUTBOX_OPERATION);

export const OUTBOX_OPERATION_LABEL = { create: "Create", update: "Update", delete: "Delete" };

export function outboxSupportsStatus(kind, status) {
  return (OUTBOX_STATUSES[kind] ?? []).includes(status);
}

// ---------------------------------------------------------------------------
// Windows services and clinics
// ---------------------------------------------------------------------------

export const LICENSE_STATUS = { VALID: "valid", EXPIRING: "expiring", INVALID: "invalid", UNVERIFIED: "unverified" };

export const LICENSE_STATUS_LABEL = {
  [LICENSE_STATUS.VALID]: "Valid",
  [LICENSE_STATUS.EXPIRING]: "Expiring soon",
  [LICENSE_STATUS.INVALID]: "Invalid",
  [LICENSE_STATUS.UNVERIFIED]: "Not verified",
};

export const LICENSE_FAILURE_REASON = {
  EXPIRED: "license_expired",
  SIGNATURE_INVALID: "signature_invalid",
  CLINIC_NOT_COVERED: "clinic_not_covered",
  ACTIVATION_LIMIT: "activation_limit_reached",
};

/** Signals a Windows service reports today vs. ones needing new instrumentation. */
export const SERVICE_SIGNAL_SOURCE = {
  heartbeat: TELEMETRY_SOURCE.SOURCE,
  version: TELEMETRY_SOURCE.SOURCE,
  lastSync: TELEMETRY_SOURCE.SOURCE,
  coreConnectivity: TELEMETRY_SOURCE.SOURCE,
  apiConnectivity: TELEMETRY_SOURCE.SOURCE,
  license: TELEMETRY_SOURCE.DERIVED,
  cpu: TELEMETRY_SOURCE.EXTENSION,
  memory: TELEMETRY_SOURCE.EXTENSION,
  disk: TELEMETRY_SOURCE.EXTENSION,
  restartHistory: TELEMETRY_SOURCE.EXTENSION,
  heartbeatHistory: TELEMETRY_SOURCE.EXTENSION,
};

// ---------------------------------------------------------------------------
// Phase 2 — backend API, databases, mobile, devices, licensing, logs
// ---------------------------------------------------------------------------

/** Which client a request came from. Kept separate from the HTTP status class. */
export const API_SOURCE = {
  MOBILE: "mobile_app",
  WINDOWS_SERVICE: "windows_service",
  CLIENT: "authorized_client",
};

export const API_SOURCE_LABEL = {
  [API_SOURCE.MOBILE]: "Mobile app",
  [API_SOURCE.WINDOWS_SERVICE]: "Windows service",
  [API_SOURCE.CLIENT]: "Authorized client",
};

export const API_SOURCES = Object.values(API_SOURCE);

/**
 * HTTP outcome classes. A 4xx is not automatically a backend failure: 401 is an
 * authentication outcome, 403 an authorization outcome, 429 rate limiting and
 * the remaining 4xx a client error. Only 5xx is a server-side failure.
 */
export const HTTP_CLASS = {
  SUCCESS: "success",
  REDIRECT: "redirect",
  CLIENT_ERROR: "client_error",
  AUTHENTICATION: "authentication",
  AUTHORIZATION: "authorization",
  RATE_LIMITED: "rate_limited",
  SERVER_ERROR: "server_error",
};

export const HTTP_CLASS_LABEL = {
  [HTTP_CLASS.SUCCESS]: "2xx success",
  [HTTP_CLASS.REDIRECT]: "3xx redirect",
  [HTTP_CLASS.CLIENT_ERROR]: "4xx client error",
  [HTTP_CLASS.AUTHENTICATION]: "401 unauthenticated",
  [HTTP_CLASS.AUTHORIZATION]: "403 forbidden",
  [HTTP_CLASS.RATE_LIMITED]: "429 rate limited",
  [HTTP_CLASS.SERVER_ERROR]: "5xx server error",
};

export const HTTP_METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE"];

/**
 * Normalized endpoint registry. Routes are templates with no identifiers, no
 * query strings and no values, so a request can never leak parameters.
 * `weight` drives volume share; the latency figures are the endpoint's own
 * baseline, never an average of other endpoints.
 */
export const API_ENDPOINT_REGISTRY = [
  { route: "/api/v1/appointments", method: "GET", weight: 22, p50: 96, p95: 288, p99: 620, category: "clinical" },
  { route: "/api/v1/appointments", method: "POST", weight: 8, p50: 148, p95: 420, p99: 940, category: "clinical" },
  { route: "/api/v1/appointments/summary", method: "GET", weight: 7, p50: 128, p95: 360, p99: 780, category: "clinical" },
  { route: "/api/v1/patients", method: "GET", weight: 12, p50: 104, p95: 312, p99: 690, category: "clinical" },
  { route: "/api/v1/patients/lookup", method: "POST", weight: 6, p50: 132, p95: 388, p99: 840, category: "clinical" },
  { route: "/api/v1/providers", method: "GET", weight: 5, p50: 84, p95: 246, p99: 520, category: "reference" },
  { route: "/api/v1/locations", method: "GET", weight: 4, p50: 78, p95: 224, p99: 480, category: "reference" },
  { route: "/api/v1/payments", method: "GET", weight: 6, p50: 118, p95: 344, p99: 720, category: "financial" },
  { route: "/api/v1/payments", method: "POST", weight: 3, p50: 186, p95: 512, p99: 1_180, category: "financial" },
  { route: "/api/v1/auth/login", method: "POST", weight: 9, p50: 212, p95: 640, p99: 1_420, category: "identity" },
  { route: "/api/v1/auth/refresh", method: "POST", weight: 11, p50: 62, p95: 184, p99: 420, category: "identity" },
  { route: "/api/v1/auth/pair", method: "POST", weight: 2, p50: 248, p95: 720, p99: 1_560, category: "identity" },
  { route: "/api/v1/devices/telemetry", method: "POST", weight: 10, p50: 72, p95: 208, p99: 460, category: "device" },
  { route: "/api/v1/sync/batch", method: "PUT", weight: 14, p50: 268, p95: 860, p99: 1_980, category: "synchronization" },
  { route: "/api/v1/sync/pull", method: "GET", weight: 13, p50: 232, p95: 780, p99: 1_720, category: "synchronization" },
  { route: "/api/v1/sync/ack", method: "POST", weight: 9, p50: 58, p95: 172, p99: 380, category: "synchronization" },
  { route: "/api/v1/licensing/validate", method: "POST", weight: 3, p50: 96, p95: 268, p99: 560, category: "licensing" },
  { route: "/api/v1/clinics/settings", method: "GET", weight: 4, p50: 88, p95: 252, p99: 540, category: "configuration" },
];

export function endpointKey(route, method) {
  return `${method} ${route}`;
}

/** Database engines, each with different collection capabilities. */
export const DB_ENGINE = {
  REMOTE_SQLSERVER: "remote_sqlserver",
  CORE_SQLSERVER: "core_sqlserver",
  MOBILE_SQLITE: "mobile_sqlite",
};

export const DB_ENGINE_LABEL = {
  [DB_ENGINE.REMOTE_SQLSERVER]: "Remote SQL Server",
  [DB_ENGINE.CORE_SQLSERVER]: "Core SQL Server",
  [DB_ENGINE.MOBILE_SQLITE]: "Mobile SQLite",
};

export const DB_ENGINE_DESCRIPTION = {
  [DB_ENGINE.REMOTE_SQLSERVER]: "Centralized database owned and operated by Sol-T Solutions.",
  [DB_ENGINE.CORE_SQLSERVER]: "Customer-side database reached through the Windows synchronization service.",
  [DB_ENGINE.MOBILE_SQLITE]: "On-device database reported by the mobile application.",
};

export const DB_METRIC = {
  CONNECTIVITY: "connectivity",
  QUERY_LATENCY: "query_latency",
  ACTIVE_CONNECTIONS: "active_connections",
  POOL_UTILISATION: "pool_utilisation",
  FAILED_OPERATIONS: "failed_operations",
  FAILED_TRANSACTIONS: "failed_transactions",
  DEADLOCKS: "deadlocks",
  LONG_RUNNING_QUERIES: "long_running_queries",
  SIZE: "size",
  GROWTH: "growth",
  STORAGE: "storage",
  MIGRATIONS: "migrations",
  BACKUP: "backup",
  SCHEMA_VERSION: "schema_version",
};

export const DB_METRIC_LABEL = {
  [DB_METRIC.CONNECTIVITY]: "Connectivity",
  [DB_METRIC.QUERY_LATENCY]: "Query latency",
  [DB_METRIC.ACTIVE_CONNECTIONS]: "Active connections",
  [DB_METRIC.POOL_UTILISATION]: "Connection pool",
  [DB_METRIC.FAILED_OPERATIONS]: "Failed operations",
  [DB_METRIC.FAILED_TRANSACTIONS]: "Failed transactions",
  [DB_METRIC.DEADLOCKS]: "Deadlocks",
  [DB_METRIC.LONG_RUNNING_QUERIES]: "Long-running queries",
  [DB_METRIC.SIZE]: "Database size",
  [DB_METRIC.GROWTH]: "Growth",
  [DB_METRIC.STORAGE]: "Storage availability",
  [DB_METRIC.MIGRATIONS]: "Migrations",
  [DB_METRIC.BACKUP]: "Backup status",
  [DB_METRIC.SCHEMA_VERSION]: "Schema version",
};

/** `unsupported` is a real answer: the collector cannot obtain it, ever. */
export const DB_METRIC_UNAVAILABLE = "unsupported";

/**
 * Per-engine capability matrix. The Core database is reached through the
 * Windows service's own credentials, so server-level diagnostics (deadlocks,
 * pool, backup) are not available there without additional permissions.
 */
export const DB_METRIC_SUPPORT = {
  [DB_ENGINE.REMOTE_SQLSERVER]: {
    [DB_METRIC.CONNECTIVITY]: TELEMETRY_SOURCE.SOURCE,
    [DB_METRIC.QUERY_LATENCY]: TELEMETRY_SOURCE.SOURCE,
    [DB_METRIC.ACTIVE_CONNECTIONS]: TELEMETRY_SOURCE.SOURCE,
    [DB_METRIC.POOL_UTILISATION]: TELEMETRY_SOURCE.SOURCE,
    [DB_METRIC.FAILED_OPERATIONS]: TELEMETRY_SOURCE.SOURCE,
    [DB_METRIC.FAILED_TRANSACTIONS]: TELEMETRY_SOURCE.SOURCE,
    [DB_METRIC.DEADLOCKS]: TELEMETRY_SOURCE.SOURCE,
    [DB_METRIC.LONG_RUNNING_QUERIES]: TELEMETRY_SOURCE.SOURCE,
    [DB_METRIC.SIZE]: TELEMETRY_SOURCE.SOURCE,
    [DB_METRIC.GROWTH]: TELEMETRY_SOURCE.DERIVED,
    [DB_METRIC.STORAGE]: TELEMETRY_SOURCE.SOURCE,
    [DB_METRIC.MIGRATIONS]: TELEMETRY_SOURCE.SOURCE,
    [DB_METRIC.BACKUP]: TELEMETRY_SOURCE.SOURCE,
    [DB_METRIC.SCHEMA_VERSION]: TELEMETRY_SOURCE.SOURCE,
  },
  [DB_ENGINE.CORE_SQLSERVER]: {
    [DB_METRIC.CONNECTIVITY]: TELEMETRY_SOURCE.SOURCE,
    [DB_METRIC.QUERY_LATENCY]: TELEMETRY_SOURCE.SOURCE,
    [DB_METRIC.ACTIVE_CONNECTIONS]: DB_METRIC_UNAVAILABLE,
    [DB_METRIC.POOL_UTILISATION]: DB_METRIC_UNAVAILABLE,
    [DB_METRIC.FAILED_OPERATIONS]: TELEMETRY_SOURCE.SOURCE,
    [DB_METRIC.FAILED_TRANSACTIONS]: TELEMETRY_SOURCE.EXTENSION,
    [DB_METRIC.DEADLOCKS]: DB_METRIC_UNAVAILABLE,
    [DB_METRIC.LONG_RUNNING_QUERIES]: DB_METRIC_UNAVAILABLE,
    [DB_METRIC.SIZE]: TELEMETRY_SOURCE.EXTENSION,
    [DB_METRIC.GROWTH]: DB_METRIC_UNAVAILABLE,
    [DB_METRIC.STORAGE]: DB_METRIC_UNAVAILABLE,
    [DB_METRIC.MIGRATIONS]: TELEMETRY_SOURCE.EXTENSION,
    [DB_METRIC.BACKUP]: DB_METRIC_UNAVAILABLE,
    [DB_METRIC.SCHEMA_VERSION]: TELEMETRY_SOURCE.EXTENSION,
  },
  [DB_ENGINE.MOBILE_SQLITE]: {
    [DB_METRIC.CONNECTIVITY]: TELEMETRY_SOURCE.SOURCE,
    [DB_METRIC.QUERY_LATENCY]: TELEMETRY_SOURCE.SOURCE,
    [DB_METRIC.ACTIVE_CONNECTIONS]: DB_METRIC_UNAVAILABLE,
    [DB_METRIC.POOL_UTILISATION]: DB_METRIC_UNAVAILABLE,
    [DB_METRIC.FAILED_OPERATIONS]: TELEMETRY_SOURCE.SOURCE,
    [DB_METRIC.FAILED_TRANSACTIONS]: DB_METRIC_UNAVAILABLE,
    [DB_METRIC.DEADLOCKS]: DB_METRIC_UNAVAILABLE,
    [DB_METRIC.LONG_RUNNING_QUERIES]: DB_METRIC_UNAVAILABLE,
    [DB_METRIC.SIZE]: TELEMETRY_SOURCE.SOURCE,
    [DB_METRIC.GROWTH]: DB_METRIC_UNAVAILABLE,
    [DB_METRIC.STORAGE]: DB_METRIC_UNAVAILABLE,
    [DB_METRIC.MIGRATIONS]: TELEMETRY_SOURCE.SOURCE,
    [DB_METRIC.BACKUP]: DB_METRIC_UNAVAILABLE,
    [DB_METRIC.SCHEMA_VERSION]: TELEMETRY_SOURCE.SOURCE,
  },
};

export function dbMetricSupport(engine, metric) {
  return DB_METRIC_SUPPORT[engine]?.[metric] ?? DB_METRIC_UNAVAILABLE;
}

export const MIGRATION_STATUS = { CURRENT: "current", PENDING: "pending", FAILED: "failed", UNKNOWN: "unknown" };

export const MIGRATION_STATUS_LABEL = {
  [MIGRATION_STATUS.CURRENT]: "Current",
  [MIGRATION_STATUS.PENDING]: "Pending",
  [MIGRATION_STATUS.FAILED]: "Failed",
  [MIGRATION_STATUS.UNKNOWN]: "Unknown",
};

export const BACKUP_STATUS = { SUCCESS: "success", FAILED: "failed", UNKNOWN: "unknown", UNSUPPORTED: "unsupported" };

/** Mobile error categories — the fingerprint's first component. */
export const MOBILE_ERROR_CATEGORY = {
  JS_RUNTIME: "js_runtime",
  UNHANDLED_REJECTION: "unhandled_rejection",
  INITIALIZATION: "initialization",
  NAVIGATION: "navigation",
  LOCAL_DATABASE: "local_database",
  NETWORK: "network",
  SYNC: "sync",
};

export const MOBILE_ERROR_CATEGORY_LABEL = {
  [MOBILE_ERROR_CATEGORY.JS_RUNTIME]: "JavaScript runtime",
  [MOBILE_ERROR_CATEGORY.UNHANDLED_REJECTION]: "Unhandled promise rejection",
  [MOBILE_ERROR_CATEGORY.INITIALIZATION]: "Initialization",
  [MOBILE_ERROR_CATEGORY.NAVIGATION]: "Navigation",
  [MOBILE_ERROR_CATEGORY.LOCAL_DATABASE]: "Local database",
  [MOBILE_ERROR_CATEGORY.NETWORK]: "Network",
  [MOBILE_ERROR_CATEGORY.SYNC]: "Synchronization",
};

/** Sanitized message templates: no payloads, no patient data, no identifiers. */
export const MOBILE_ERROR_TEMPLATES = [
  { category: MOBILE_ERROR_CATEGORY.JS_RUNTIME, severity: SEVERITY.ERROR, message: "TypeError: cannot read property of undefined" },
  { category: MOBILE_ERROR_CATEGORY.JS_RUNTIME, severity: SEVERITY.ERROR, message: "ReferenceError: variable is not defined" },
  { category: MOBILE_ERROR_CATEGORY.UNHANDLED_REJECTION, severity: SEVERITY.WARNING, message: "Unhandled promise rejection in request pipeline" },
  { category: MOBILE_ERROR_CATEGORY.INITIALIZATION, severity: SEVERITY.CRITICAL, message: "Application bootstrap failed before first render" },
  { category: MOBILE_ERROR_CATEGORY.NAVIGATION, severity: SEVERITY.WARNING, message: "Navigation state could not be restored" },
  { category: MOBILE_ERROR_CATEGORY.LOCAL_DATABASE, severity: SEVERITY.ERROR, message: "Local database migration failed" },
  { category: MOBILE_ERROR_CATEGORY.LOCAL_DATABASE, severity: SEVERITY.ERROR, message: "Local database query failed" },
  { category: MOBILE_ERROR_CATEGORY.NETWORK, severity: SEVERITY.WARNING, message: "Request timed out after the configured timeout" },
  { category: MOBILE_ERROR_CATEGORY.NETWORK, severity: SEVERITY.WARNING, message: "No connectivity while a request was in flight" },
  { category: MOBILE_ERROR_CATEGORY.SYNC, severity: SEVERITY.WARNING, message: "Synchronization aborted: remote rejected the batch" },
];

export const MOBILE_PERF_METRIC = {
  COLD_START: "cold_start",
  WARM_START: "warm_start",
  SCREEN_LOAD: "screen_load",
  NAVIGATION: "navigation",
  API_REQUEST: "api_request",
  DB_QUERY: "db_query",
  SYNC: "sync",
};

export const MOBILE_PERF_METRIC_LABEL = {
  [MOBILE_PERF_METRIC.COLD_START]: "Cold startup",
  [MOBILE_PERF_METRIC.WARM_START]: "Warm startup",
  [MOBILE_PERF_METRIC.SCREEN_LOAD]: "Screen load",
  [MOBILE_PERF_METRIC.NAVIGATION]: "Navigation",
  [MOBILE_PERF_METRIC.API_REQUEST]: "API request",
  [MOBILE_PERF_METRIC.DB_QUERY]: "Local database query",
  [MOBILE_PERF_METRIC.SYNC]: "Synchronization",
};

export const MOBILE_PERF_METRICS = Object.values(MOBILE_PERF_METRIC);

export const NETWORK_TYPE = { WIFI: "wifi", CELLULAR: "cellular", OFFLINE: "offline" };

export const NETWORK_TYPE_LABEL = {
  [NETWORK_TYPE.WIFI]: "Wi-Fi",
  [NETWORK_TYPE.CELLULAR]: "Cellular",
  [NETWORK_TYPE.OFFLINE]: "Offline",
};

export const NETWORK_OUTCOME = { SUCCESS: "success", FAILURE: "failure", TIMEOUT: "timeout" };

/** Device reporting freshness. Registered, reporting and active are different things. */
export const DEVICE_REPORTING = { REPORTING: "reporting", DELAYED: "delayed", SILENT: "silent", NEVER: "never" };

export const DEVICE_REPORTING_LABEL = {
  [DEVICE_REPORTING.REPORTING]: "Reporting",
  [DEVICE_REPORTING.DELAYED]: "Delayed",
  [DEVICE_REPORTING.SILENT]: "Silent",
  [DEVICE_REPORTING.NEVER]: "Never reported",
};

export const DEVICE_REPORTING_THRESHOLDS = { reportingMs: 15 * 60_000, delayedMs: 6 * 3_600_000 };

export const DEVICE_MODELS = {
  ios: ["iPhone 13", "iPhone 14", "iPhone 15", "iPad (9th gen)"],
  android: ["Pixel 7", "Galaxy A54", "Galaxy S23", "Moto G84"],
};

export const LICENSE_ELIGIBILITY = { ELIGIBLE: "eligible", INELIGIBLE: "ineligible", UNKNOWN: "unknown" };

export const LICENSE_ELIGIBILITY_LABEL = {
  [LICENSE_ELIGIBILITY.ELIGIBLE]: "Eligible to synchronize",
  [LICENSE_ELIGIBILITY.INELIGIBLE]: "Not eligible",
  [LICENSE_ELIGIBILITY.UNKNOWN]: "Unknown",
};

export const LICENSE_PRODUCT = { DENTROOPER_360: "dentrooper-360-sync" };

/** Structured log sources. The Windows service's local file logger is not one of them. */
export const LOG_SOURCE_REGISTRY = [
  { key: "backend_api", label: "Backend API", component: COMPONENT.BACKEND_API, category: "application" },
  { key: "auth_service", label: "Authentication & security", component: COMPONENT.AUTH_SERVICE, category: "security" },
  { key: "sync_engine", label: "Synchronization engine", component: COMPONENT.SYNC_ENGINE, category: "application" },
  { key: "windows_service", label: "Windows services", component: COMPONENT.WINDOWS_SERVICE, category: "infrastructure" },
  { key: "mobile_app", label: "Mobile applications", component: COMPONENT.MOBILE_APP, category: "client" },
  { key: "remote_sqlserver", label: "Remote SQL Server diagnostics", component: COMPONENT.REMOTE_DATABASE, category: "database" },
  { key: "core_sqlserver", label: "Core database diagnostics", component: COMPONENT.WINDOWS_SERVICE, category: "database" },
  { key: "mobile_sqlite", label: "Mobile SQLite diagnostics", component: COMPONENT.MOBILE_APP, category: "database" },
  { key: "licensing", label: "Licensing", component: COMPONENT.WINDOWS_SERVICE, category: "licensing" },
];

export const LOG_SOURCE_LABEL = Object.fromEntries(LOG_SOURCE_REGISTRY.map((entry) => [entry.key, entry.label]));

export const LOG_SOURCE_KEYS = LOG_SOURCE_REGISTRY.map((entry) => entry.key);

export const BUFFER_LIMITS = {
  apiRequests: 600,
  systemLogs: 900,
  mobileErrors: 400,
  mobilePerf: 300,
  networkSamples: 300,
  licenseValidations: 300,
  databaseSamples: 300,
};

/** Predefined simulation scenarios. Every key is handled by the engine. */
export const SCENARIOS = [
  { key: "normal", label: "Normal operation", description: "Clears the active scenario and restores the healthy baseline.", group: "baseline" },
  { key: "service_fleet_failure", label: "Windows service outage", description: "Customer sync services stop heartbeating; their clinics go stale.", group: "infrastructure" },
  { key: "database_unreachable", label: "Core database disconnection", description: "The central SQL Server stops responding; sync and API fail.", group: "infrastructure" },
  { key: "api_outage", label: "Backend API connectivity failure", description: "API error rate spikes, availability drops and latency climbs.", group: "infrastructure" },
  { key: "sync_backlog", label: "Growing synchronization backlog", description: "Outbox queues grow faster than they drain.", group: "synchronization" },
  { key: "stuck_batch", label: "Stuck synchronization batch", description: "A batch stays in processing well past its expected duration.", group: "synchronization" },
  { key: "partial_sync_failure", label: "Partial synchronization failure", description: "Runs complete with failed records and conflicts.", group: "synchronization" },
  { key: "repeated_sync_failure", label: "Repeated synchronization failure", description: "One clinic fails repeatedly until an incident opens.", group: "synchronization" },
  { key: "auth_attack", label: "Elevated authentication failures", description: "Failed sign-ins and token refresh errors spike.", group: "security" },
  { key: "token_reuse", label: "Token reuse detection", description: "Refresh token reuse is detected across several devices.", group: "security" },
  { key: "account_lockout", label: "Account lockout", description: "Repeated failures lock accounts across clinics.", group: "security" },
  { key: "license_failure", label: "License validation failure", description: "A service cannot validate its license and stops syncing.", group: "licensing" },
  { key: "delayed_sync", label: "Delayed clinic synchronization", description: "One clinic falls behind without failing outright.", group: "synchronization" },
  { key: "multi_clinic_issue", label: "Multiple simultaneous clinic issues", description: "Several clinics degrade for different reasons at once.", group: "incident" },
  { key: "stale_telemetry", label: "Missing or stale telemetry", description: "Services stop reporting; states become unknown, never healthy.", group: "telemetry" },

  // Phase 2 — backend API
  { key: "api_volume_spike", label: "Increased API request volume", description: "Request volume roughly triples; latency and concurrency follow.", group: "api" },
  { key: "api_latency_spike", label: "API latency spike", description: "Response times climb across every endpoint without added errors.", group: "api" },
  { key: "http_500_spike", label: "Elevated HTTP 500 errors", description: "Unhandled exceptions produce a server error spike.", group: "api" },
  { key: "http_429_spike", label: "Excessive HTTP 429 responses", description: "Rate limiting rejects a large share of client requests.", group: "api" },
  { key: "backend_outage", label: "Backend API outage and recovery", description: "The API stops answering; availability drops to zero.", group: "api" },
  { key: "backend_process_restart", label: "Backend process restart", description: "The API process restarts and uptime resets.", group: "api" },
  { key: "backend_memory_pressure", label: "Increased backend memory consumption", description: "Process memory and managed heap climb toward the limit.", group: "api" },
  { key: "thread_pool_saturation", label: "Thread pool saturation", description: "Thread pool utilisation stays pinned; requests queue.", group: "api" },

  // Phase 2 — databases
  { key: "remote_db_connectivity_failure", label: "Remote SQL Server connectivity failure", description: "The central database refuses connections; API and sync fail.", group: "database" },
  { key: "db_slow_queries", label: "Slow database queries", description: "Query duration climbs and long-running queries appear.", group: "database" },
  { key: "db_transaction_failures", label: "Failed database transactions", description: "Transaction failures and failed operations rise together.", group: "database" },
  { key: "db_deadlocks", label: "Database deadlocks", description: "Deadlocks appear repeatedly and are retried.", group: "database" },
  { key: "core_db_connectivity_failure", label: "Core database connectivity failure", description: "Customer Core databases are unreachable from their service.", group: "database" },

  // Phase 2 — mobile and devices
  { key: "mobile_network_timeouts", label: "Mobile network timeouts", description: "Requests from devices time out; backend stays healthy.", group: "mobile" },
  { key: "mobile_js_errors", label: "JavaScript runtime errors", description: "A burst of runtime errors across devices and versions.", group: "mobile" },
  { key: "mobile_migration_failure", label: "Mobile database migration failure", description: "Local SQLite migrations fail on a subset of devices.", group: "mobile" },
  { key: "mobile_slow_startup", label: "Increased application startup duration", description: "Cold and warm startup durations climb.", group: "mobile" },
  { key: "mobile_version_errors", label: "Application-version-specific errors", description: "Errors concentrate on one application version.", group: "mobile" },
  { key: "mobile_outdated_versions", label: "Outdated mobile application versions", description: "A large share of devices report an old application version.", group: "mobile" },
  { key: "device_lockout", label: "Device lockout", description: "Repeated pairing failures lock several devices.", group: "mobile" },

  // Phase 2 — licensing and telemetry
  { key: "licensing_validation_failure", label: "Licensing validation failure", description: "Eligibility evaluation fails for several clinics.", group: "licensing" },
  { key: "missing_telemetry", label: "Missing telemetry", description: "Collectors stop reporting; states become unknown.", group: "telemetry" },
  { key: "concurrent_component_failures", label: "Multiple concurrent component failures", description: "Backend, Core databases and mobile clients fail together.", group: "incident" },
];

export function getScenario(key) {
  return SCENARIOS.find((scenario) => scenario.key === key) ?? null;
}

// ---------------------------------------------------------------------------
// Typed shapes
// ---------------------------------------------------------------------------

/**
 * @typedef {Object} Customer
 * @property {string} id
 * @property {string} name
 * @property {string} code          tenant code reported by the Windows service
 * @property {string} region
 * @property {string} country
 * @property {"enterprise"|"standard"} plan
 * @property {number} deviceCount
 * @property {number} serviceInstanceCount
 * @property {string[]} serviceInstanceIds
 * @property {number} lastSeenAt
 */

/**
 * @typedef {Object} Device
 * @property {string} id
 * @property {string} customerId
 * @property {"ios"|"android"} platform
 * @property {string} appVersion
 * @property {string} osVersion
 * @property {number} registeredAt
 * @property {number} lastSeenAt
 * @property {boolean} sessionValid
 * @property {string} sessionId
 * @property {string} accountId
 * @property {boolean} locked
 */

/**
 * @typedef {Object} ServiceInstance
 * @property {string} id
 * @property {string} customerId        primary clinic (kept for compatibility)
 * @property {string[]} clinicIds       every clinic this installation manages
 * @property {string} name
 * @property {string} hostname
 * @property {string} version
 * @property {HealthState} state
 * @property {number|null} lastHeartbeatAt
 * @property {number|null} heartbeatLagMs
 * @property {string|null} reason
 * @property {number} installedAt
 * @property {number|null} lastRestartAt
 * @property {string} licenseStatus
 * @property {string|null} licenseFailureReason
 * @property {boolean} coreConnectivity
 * @property {boolean} apiConnectivity
 * @property {number|null} lastSyncAt
 * @property {string|null} currentActivity
 * @property {number} uptimeMs
 * @property {{cpu:number, memory:number, diskFreeGb:number}} resources
 * @property {{t:number, lagMs:number}[]} heartbeatHistory
 */

/**
 * @typedef {Object} AuthAuditRecord
 * @property {string} id
 * @property {string} eventType
 * @property {number} occurredAt
 * @property {string|null} providerId
 * @property {string|null} accountId
 * @property {string|null} customerId
 * @property {string|null} fromCustomerId
 * @property {string|null} toCustomerId
 * @property {string|null} deviceId
 * @property {string|null} sessionId
 * @property {boolean} succeeded
 * @property {string|null} failureReason
 * @property {string|null} ipAddress
 * @property {Object<string, string|number|boolean|null>|null} metadataJson
 * @property {{severity: Severity, category: string, risk: string, securityRelevant: boolean, label: string}} derived
 */

/**
 * @typedef {Object} SyncExecution
 * @property {string} id
 * @property {string} syncRunId
 * @property {string[]} batchIds
 * @property {string} customerId
 * @property {string} tenantCode
 * @property {string} serviceInstanceId
 * @property {string} direction
 * @property {number} startedAt
 * @property {number|null} completedAt
 * @property {number|null} durationMs
 * @property {string} status
 * @property {number} recordCount
 * @property {number} createdCount
 * @property {number} updatedCount
 * @property {number} deletedCount
 * @property {number} failedCount
 * @property {number} conflictCount
 * @property {number} retryCount
 * @property {string|null} errorCode
 * @property {string|null} errorMessage
 * @property {Array<{entityType:string, created:number, updated:number, deleted:number, failed:number, status:string}>} entityResults
 * @property {string} correlationId
 */

/**
 * @typedef {Object} RemoteOutboxRecord
 * @property {string} id
 * @property {string} customerId
 * @property {string} entityType
 * @property {string} entityId
 * @property {string} operation
 * @property {string} status
 * @property {string} batchId
 * @property {number} createdAt
 * @property {number|null} processedAt
 * @property {string|null} errorCode
 * @property {string|null} errorMessage
 */

/**
 * @typedef {Object} CoreOutboxRecord
 * @property {string} outboxId
 * @property {string} customerId
 * @property {string} tableName
 * @property {string} operation
 * @property {string} coreId
 * @property {string} mobileId
 * @property {string} status
 * @property {string} batchId
 * @property {number} createdAt
 * @property {number|null} claimedAt
 * @property {number|null} completedAt
 * @property {string|null} errorMessage
 */

/**
 * @typedef {Object} ComponentHealth
 * @property {string} component
 * @property {string} label
 * @property {HealthState} state
 * @property {boolean} stale
 * @property {number|null} lastTelemetryAt
 * @property {string} reason
 * @property {string|null} href
 * @property {Object<string, number>} [signals]
 */

/**
 * @typedef {Object} MonitoringEvent
 * @property {string} id
 * @property {string} schemaVersion
 * @property {number} timestamp
 * @property {number} receivedAt
 * @property {string} source
 * @property {string} component
 * @property {string} [instanceId]
 * @property {string} [customerId]
 * @property {Severity} severity
 * @property {string} eventType
 * @property {string} [correlationId]
 * @property {number} [durationMs]
 * @property {string} [errorCode]
 * @property {Object<string, string|number|boolean|null>} [metadata]
 * @property {string} message
 */

/**
 * @typedef {Object} Incident
 * @property {string} id
 * @property {string} title
 * @property {string} summary
 * @property {Severity} severity
 * @property {string} component
 * @property {string|null} customerId
 * @property {"open"|"resolved"} status
 * @property {number} startedAt
 * @property {number|null} resolvedAt
 * @property {"threshold"|"scenario"} detectedBy
 * @property {Object<string, string|number>} [signal]
 */

/**
 * Snapshot of the whole monitored estate at one instant, as returned by any
 * monitoring data provider.
 *
 * @typedef {Object} MonitoringSnapshot
 * @property {number} version
 * @property {number} seed
 * @property {number} clock
 * @property {boolean} paused
 * @property {string|null} scenarioKey
 * @property {number} lastTickAt
 * @property {number} tickMs
 * @property {boolean} simulated
 * @property {Customer[]} customers
 * @property {Device[]} devices
 * @property {ServiceInstance[]} services
 * @property {MonitoringEvent[]} events
 * @property {AuthAuditRecord[]} authEvents
 * @property {SyncExecution[]} syncExecutions
 * @property {RemoteOutboxRecord[]} remoteOutbox
 * @property {CoreOutboxRecord[]} coreOutbox
 * @property {Object} queues        per-clinic outbox aggregates
 * @property {Object[]} outbox      legacy per-clinic pending summary (overview)
 * @property {Incident[]} incidents
 * @property {ApiRequest[]} apiRequests
 * @property {BackendState} backend
 * @property {DatabaseInstance[]} dbInstances
 * @property {DatabaseMetricSample[]} dbSamples
 * @property {MobileApplicationEvent[]} mobileErrors
 * @property {MobilePerformanceSample[]} mobilePerf
 * @property {NetworkSample[]} networkSamples
 * @property {LicenseValidationEvent[]} licenseValidations
 * @property {SystemLogEntry[]} logs
 */

// ---------------------------------------------------------------------------
// Phase 2 typed shapes
// ---------------------------------------------------------------------------

/**
 * One observed API request. Never carries bodies, headers, query strings or
 * credentials: `route` is a normalized template and `errorCode` is allowlisted.
 *
 * @typedef {Object} ApiRequest
 * @property {string} id                request identifier reported by the middleware
 * @property {string} correlationId
 * @property {number} timestamp         UTC epoch ms
 * @property {string} route             normalized endpoint route
 * @property {string} method
 * @property {number} status            HTTP status code
 * @property {string} outcome           HTTP_CLASS classification (derived)
 * @property {number} durationMs
 * @property {string} source            API_SOURCE
 * @property {string|null} customerId
 * @property {string} instanceId        backend instance identifier
 * @property {number} requestBytes
 * @property {number} responseBytes
 * @property {string|null} errorCode    sanitized, allowlisted
 */

/**
 * Per-endpoint aggregates for the selected window.
 *
 * @typedef {Object} ApiEndpointMetrics
 * @property {string} route
 * @property {string} method
 * @property {string} category
 * @property {number} requests
 * @property {number|null} successRate        percent, null when no requests
 * @property {number|null} clientErrorRate
 * @property {number|null} serverErrorRate
 * @property {number} avgDurationMs
 * @property {number} p50
 * @property {number} p95
 * @property {number} p99
 * @property {number|null} lastRequestAt
 * @property {number|null} lastErrorAt
 */

/**
 * Backend runtime. Every field is an extension: it needs new instrumentation.
 *
 * @typedef {Object} BackendRuntimeMetrics
 * @property {number} cpuPct
 * @property {number} memoryMb
 * @property {number} heapMb
 * @property {number} gcPauseMs
 * @property {number} threadPoolPct
 * @property {number} activeRequests
 * @property {number} uptimeMs
 * @property {string} version
 * @property {Array<{at:number, reason:string}>} restarts
 */

/**
 * @typedef {Object} BackendState
 * @property {string} version
 * @property {boolean} available
 * @property {number} startedAt
 * @property {number} uptimeMs
 * @property {number} lastTelemetryAt
 * @property {Array<{id:string, name:string, region:string, state:string, version:string}>} instances
 * @property {BackendRuntimeMetrics} runtime
 */

/**
 * One database the platform depends on. `engine` decides which metrics exist.
 *
 * @typedef {Object} DatabaseInstance
 * @property {string} id
 * @property {string} engine            DB_ENGINE
 * @property {string} name
 * @property {string|null} customerId
 * @property {string|null} serviceInstanceId
 * @property {boolean} connected
 * @property {number|null} lastCheckAt
 * @property {number|null} lastSuccessAt
 * @property {number} sizeGb
 * @property {number} latencyP95Ms
 * @property {number} failedOperations
 * @property {number} failedTransactions
 * @property {number} deadlocks
 * @property {number} longRunningQueries
 * @property {number} activeConnections
 * @property {number} poolUtilisationPct
 * @property {number} storageUsedPct
 * @property {string} migrationStatus
 * @property {string} schemaVersion
 * @property {string} backupStatus
 * @property {number} outboxPending
 */

/**
 * @typedef {Object} DatabaseMetricSample
 * @property {string} id
 * @property {string} instanceId
 * @property {string} engine
 * @property {string} operation           normalized operation name, never SQL text
 * @property {number} durationMs
 * @property {boolean} succeeded
 * @property {string|null} errorCode
 * @property {number} occurredAt
 */

/**
 * @typedef {Object} DatabaseHealthSnapshot
 * @property {string} instanceId
 * @property {string} engine
 * @property {string} state               HealthState
 * @property {boolean} stale
 * @property {number|null} lastCheckAt
 * @property {string[]} reasons
 */

/**
 * @typedef {Object} MobileApplicationEvent
 * @property {string} id
 * @property {string} fingerprint
 * @property {string} category
 * @property {string} severity
 * @property {string} message             sanitized
 * @property {string|null} stack          sanitized stack trace, when available
 * @property {string} platform
 * @property {string} appVersion
 * @property {string} deviceId
 * @property {string} customerId
 * @property {number} occurredAt
 * @property {string} correlationId
 */

/**
 * @typedef {Object} MobilePerformanceSample
 * @property {string} id
 * @property {string} metric              MOBILE_PERF_METRIC
 * @property {number} durationMs
 * @property {string} platform
 * @property {string} appVersion
 * @property {string} deviceModel
 * @property {string} deviceId
 * @property {number} occurredAt
 */

/**
 * @typedef {Object} NetworkSample
 * @property {string} id
 * @property {string} deviceId
 * @property {string} customerId
 * @property {string} networkType       NETWORK_TYPE
 * @property {string} outcome           NETWORK_OUTCOME
 * @property {number} durationMs
 * @property {number} occurredAt
 */

/**
 * @typedef {Object} DeviceInventoryItem
 * @property {string} id                 pairing record identifier
 * @property {string} deviceId           physical device identifier
 * @property {string} name
 * @property {string[]} clinicIds        clinic memberships
 * @property {string} platform
 * @property {string} appVersion
 * @property {string} osVersion
 * @property {string} model
 * @property {number} pairedAt
 * @property {number|null} lastSeenAt
 * @property {number|null} lastTelemetryAt
 * @property {number|null} lastSyncAt
 * @property {boolean} locked
 * @property {number|null} lockedUntil
 * @property {number} failedAttempts
 * @property {number} sessionCount
 * @property {number} errorCount
 * @property {string} reporting          DEVICE_REPORTING
 */

/**
 * @typedef {Object} DeviceHealthSnapshot
 * @property {string} deviceId
 * @property {string} reporting
 * @property {string} state              HealthState
 * @property {boolean} syncDelayed
 * @property {boolean} locked
 * @property {string[]} reasons
 */

/**
 * @typedef {Object} LicenseValidationEvent
 * @property {string} id
 * @property {string} customerId
 * @property {string|null} serviceInstanceId
 * @property {string} productId
 * @property {string} eligibility        LICENSE_ELIGIBILITY
 * @property {string|null} failureReason sanitized
 * @property {string|null} licensedCustomerId
 * @property {number} evaluatedAt
 * @property {string} source             "windows_service"
 */

/**
 * @typedef {Object} SystemLogEntry
 * @property {string} id
 * @property {number} timestamp
 * @property {number} receivedAt
 * @property {string} source             LOG_SOURCE_KEYS
 * @property {string} category
 * @property {string} component
 * @property {string} severity
 * @property {string} eventType
 * @property {string} message            sanitized
 * @property {string|null} customerId
 * @property {string|null} instanceId
 * @property {string|null} deviceId
 * @property {string|null} correlationId
 * @property {string|null} requestId
 * @property {string|null} syncRunId
 * @property {string|null} errorCode
 * @property {Object<string, string|number|boolean|null>|null} metadata
 */

/**
 * @typedef {Object} ErrorGroup
 * @property {string} id                 stable fingerprint
 * @property {string} category
 * @property {string} severity
 * @property {string} message
 * @property {number} firstAt
 * @property {number} lastAt
 * @property {number} occurrences
 * @property {string[]} deviceIds
 * @property {string[]} appVersions
 * @property {string[]} platforms
 * @property {string|null} stack
 * @property {string[]} eventIds
 */

// ---------------------------------------------------------------------------
// Phase 3 — distributed tracing
// ---------------------------------------------------------------------------

export const TRACE_STATUS = { OK: "ok", ERROR: "error", INCOMPLETE: "incomplete" };

export const TRACE_STATUS_LABEL = { ok: "OK", error: "Failed", incomplete: "Partially captured" };

export const TRACE_KIND = { REQUEST: "request", WORKFLOW: "workflow" };

export const TRACE_KIND_LABEL = { request: "Single request", workflow: "Long-running workflow" };

export const SPAN_STATUS = { OK: "ok", ERROR: "error", UNKNOWN: "unknown" };

export const SPAN_COMPONENT = {
  MOBILE_APP: "mobile_app",
  MOBILE_DB: "mobile_sqlite",
  BACKEND_API: "backend_api",
  SYNC_ENGINE: "sync_engine",
  REMOTE_DB: "remote_sqlserver",
  WINDOWS_SERVICE: "windows_service",
  CORE_DB: "core_sqlserver",
};

export const SPAN_COMPONENT_LABEL = {
  mobile_app: "Mobile application",
  mobile_sqlite: "Mobile SQLite",
  backend_api: "Backend API",
  sync_engine: "Synchronization engine",
  remote_sqlserver: "Remote SQL Server",
  windows_service: "Windows service",
  core_sqlserver: "Core SQL Server",
};

export const SPAN_COMPONENT_COLOR = {
  mobile_app: "blue",
  mobile_sqlite: "cyan",
  backend_api: "teal",
  sync_engine: "violet",
  remote_sqlserver: "amber",
  windows_service: "green",
  core_sqlserver: "red",
};

/** Span attribute allowlist. Nothing outside this list may ever be attached. */
export const SPAN_ATTRIBUTE_ALLOWLIST = [
  { key: "http.method", label: "HTTP method" },
  { key: "http.route", label: "HTTP route" },
  { key: "http.status_code", label: "HTTP status" },
  { key: "db.system", label: "Database system" },
  { key: "db.operation", label: "Database operation" },
  { key: "db.fingerprint", label: "Query fingerprint" },
  { key: "sync.direction", label: "Synchronization direction" },
  { key: "sync.entity", label: "Entity type" },
  { key: "sync.batch_id", label: "Batch identifier" },
  { key: "records.count", label: "Records processed" },
  { key: "retry.count", label: "Retry count" },
  { key: "queue.depth", label: "Queue depth" },
  { key: "bytes.in", label: "Request bytes" },
  { key: "bytes.out", label: "Response bytes" },
  { key: "validation.stage", label: "Validation stage" },
  { key: "validation.result", label: "Validation result" },
];

export const SPAN_ATTRIBUTE_KEYS = SPAN_ATTRIBUTE_ALLOWLIST.map((entry) => entry.key);

export const TRACE_OPERATIONS = [
  { key: "mobile_sync_push", label: "Mobile synchronization push", component: SPAN_COMPONENT.MOBILE_APP, kind: TRACE_KIND.REQUEST, baseDurationMs: 1600 },
  { key: "mobile_sync_pull", label: "Mobile synchronization pull", component: SPAN_COMPONENT.MOBILE_APP, kind: TRACE_KIND.REQUEST, baseDurationMs: 2200 },
  { key: "core_batch_push", label: "Core batch push", component: SPAN_COMPONENT.WINDOWS_SERVICE, kind: TRACE_KIND.REQUEST, baseDurationMs: 5400 },
  { key: "auth_login", label: "Account sign-in", component: SPAN_COMPONENT.MOBILE_APP, kind: TRACE_KIND.REQUEST, baseDurationMs: 820 },
  { key: "clinic_bootstrap", label: "Clinic bootstrap", component: SPAN_COMPONENT.MOBILE_APP, kind: TRACE_KIND.REQUEST, baseDurationMs: 3200 },
  { key: "appointment_query", label: "Appointment query", component: SPAN_COMPONENT.BACKEND_API, kind: TRACE_KIND.REQUEST, baseDurationMs: 440 },
  { key: "device_pairing", label: "Device pairing", component: SPAN_COMPONENT.MOBILE_APP, kind: TRACE_KIND.REQUEST, baseDurationMs: 1200 },
  { key: "license_validation", label: "License validation", component: SPAN_COMPONENT.WINDOWS_SERVICE, kind: TRACE_KIND.REQUEST, baseDurationMs: 660 },
  { key: "calendar_load", label: "Calendar load", component: SPAN_COMPONENT.MOBILE_APP, kind: TRACE_KIND.REQUEST, baseDurationMs: 880 },
  { key: "sync_workflow", label: "Clinic synchronization workflow", component: SPAN_COMPONENT.WINDOWS_SERVICE, kind: TRACE_KIND.WORKFLOW, baseDurationMs: 48000 },
];

export function traceOperation(key) {
  return TRACE_OPERATIONS.find((entry) => entry.key === key) ?? null;
}

export const TRACE_SORT_KEYS = ["startedAt", "durationMs", "spanCount", "failedSpans", "operation"];

// ---------------------------------------------------------------------------
// Phase 3 — native crashes
// ---------------------------------------------------------------------------

export const CRASH_CATEGORY = {
  NATIVE_EXCEPTION: "native_exception",
  ANR: "anr",
  OUT_OF_MEMORY: "out_of_memory",
  WATCHDOG: "watchdog",
  STACK_OVERFLOW: "stack_overflow",
  ILLEGAL_STATE: "illegal_state",
};

export const CRASH_CATEGORY_LABEL = {
  native_exception: "Native exception",
  anr: "Application not responding",
  out_of_memory: "Out of memory",
  watchdog: "Watchdog termination",
  stack_overflow: "Stack overflow",
  illegal_state: "Illegal state",
};

export const SYMBOLICATION_STATUS = {
  SYMBOLICATED: "symbolicated",
  PARTIAL: "partial",
  UNSYMBOLICATED: "unsymbolicated",
  PENDING: "pending",
};

export const SYMBOLICATION_STATUS_LABEL = {
  symbolicated: "Symbolicated",
  partial: "Partially symbolicated",
  unsymbolicated: "Unsymbolicated",
  pending: "Pending symbols",
};

export const BREADCRUMB_CATEGORY = {
  LIFECYCLE: "lifecycle",
  NAVIGATION: "navigation",
  NETWORK: "network",
  SYNC: "sync",
  MEMORY: "memory",
  UI: "ui",
};

export const BREADCRUMB_CATEGORY_LABEL = {
  lifecycle: "Lifecycle",
  navigation: "Navigation",
  network: "Network",
  sync: "Synchronization",
  memory: "Memory",
  ui: "Interface",
};

/** Breadcrumb fields a client may attach. Free text and identifiers are excluded. */
export const BREADCRUMB_FIELDS = ["category", "name", "screenKey", "durationMs", "outcome", "memoryMb", "count"];

export const CRASH_SORT_KEYS = ["occurrences", "lastAt", "firstAt", "deviceCount"];

// ---------------------------------------------------------------------------
// Phase 3 — releases and regressions
// ---------------------------------------------------------------------------

export const RELEASE_COMPONENT = {
  MOBILE: "mobile_app",
  BACKEND: "backend_api",
  WINDOWS_SERVICE: "windows_service",
  DATABASE_SCHEMA: "database_schema",
};

export const RELEASE_COMPONENT_LABEL = {
  mobile_app: "Mobile application",
  backend_api: "Backend API",
  windows_service: "Windows synchronization service",
  database_schema: "Database schema",
};

export const RELEASE_STATUS = { CURRENT: "current", PREVIOUS: "previous", RETIRED: "retired" };

export const RELEASE_STATUS_LABEL = { current: "Current", previous: "Previous", retired: "Retired" };

export const REGRESSION_METRIC = {
  API_LATENCY_P95: "api_latency_p95",
  API_ERROR_RATE: "api_error_rate",
  SYNC_DURATION_P95: "sync_duration_p95",
  SYNC_SUCCESS_RATE: "sync_success_rate",
  MOBILE_STARTUP_P95: "mobile_startup_p95",
  NATIVE_CRASH_RATE: "native_crash_rate",
  JS_ERROR_RATE: "js_error_rate",
  CALENDAR_FRAME_TIME_P95: "calendar_frame_time_p95",
  DB_QUERY_P95: "db_query_p95",
  BACKEND_MEMORY: "backend_memory",
  CPU_UTILISATION: "cpu_utilisation",
};

/**
 * Detection rules. `minSamples` is a hard gate: below it no verdict is issued.
 * The method is a threshold shift over an evaluation window, not a statistical
 * significance test, and the interface says so.
 */
export const REGRESSION_RULES = [
  { metric: REGRESSION_METRIC.API_LATENCY_P95, label: "API P95 response latency", component: COMPONENT.BACKEND_API, unit: "ms", direction: "higher_is_worse", minSamples: 200, thresholdPct: 25 },
  { metric: REGRESSION_METRIC.API_ERROR_RATE, label: "API server error rate", component: COMPONENT.BACKEND_API, unit: "%", direction: "higher_is_worse", minSamples: 200, thresholdPct: 50 },
  { metric: REGRESSION_METRIC.SYNC_DURATION_P95, label: "Synchronization P95 duration", component: COMPONENT.SYNC_ENGINE, unit: "ms", direction: "higher_is_worse", minSamples: 40, thresholdPct: 25 },
  { metric: REGRESSION_METRIC.SYNC_SUCCESS_RATE, label: "Synchronization success rate", component: COMPONENT.SYNC_ENGINE, unit: "%", direction: "lower_is_worse", minSamples: 40, thresholdPct: 8 },
  { metric: REGRESSION_METRIC.MOBILE_STARTUP_P95, label: "Mobile startup P95", component: COMPONENT.MOBILE_APP, unit: "ms", direction: "higher_is_worse", minSamples: 30, thresholdPct: 20 },
  { metric: REGRESSION_METRIC.NATIVE_CRASH_RATE, label: "Native crash rate", component: COMPONENT.MOBILE_APP, unit: "%", direction: "higher_is_worse", minSamples: 100, thresholdPct: 40 },
  { metric: REGRESSION_METRIC.JS_ERROR_RATE, label: "JavaScript error rate", component: COMPONENT.MOBILE_APP, unit: "%", direction: "higher_is_worse", minSamples: 100, thresholdPct: 40 },
  { metric: REGRESSION_METRIC.CALENDAR_FRAME_TIME_P95, label: "Calendar P95 frame time", component: COMPONENT.MOBILE_APP, unit: "ms", direction: "higher_is_worse", minSamples: 30, thresholdPct: 20 },
  { metric: REGRESSION_METRIC.DB_QUERY_P95, label: "Database P95 query duration", component: COMPONENT.REMOTE_DATABASE, unit: "ms", direction: "higher_is_worse", minSamples: 60, thresholdPct: 30 },
  { metric: REGRESSION_METRIC.BACKEND_MEMORY, label: "Backend process memory", component: COMPONENT.BACKEND_API, unit: "MB", direction: "higher_is_worse", minSamples: 60, thresholdPct: 25 },
  { metric: REGRESSION_METRIC.CPU_UTILISATION, label: "CPU utilisation", component: COMPONENT.BACKEND_API, unit: "%", direction: "higher_is_worse", minSamples: 60, thresholdPct: 25 },
];

export function regressionRule(metric) {
  return REGRESSION_RULES.find((rule) => rule.metric === metric) ?? null;
}

export const DETECTION_METHOD = { THRESHOLD: "threshold_shift", INSUFFICIENT: "insufficient_samples" };

export const DETECTION_METHOD_LABEL = {
  threshold_shift: "Threshold shift over the evaluation window",
  insufficient_samples: "Not evaluated: sample size below the minimum",
};

export const REGRESSION_STATE = { DETECTED: "detected", WITHIN: "within_threshold", INSUFFICIENT: "insufficient_samples" };

// ---------------------------------------------------------------------------
// Phase 3 — usage analytics and telemetry pipeline
// ---------------------------------------------------------------------------

export const USAGE_MODULE = {
  STARTUP: "startup",
  AUTHENTICATION: "authentication",
  CALENDAR: "calendar",
  PATIENTS: "patients",
  PAYMENTS: "payments",
  RECALLS: "recalls",
  SETTINGS: "settings",
  SYNCHRONIZATION: "synchronization",
};

export const USAGE_MODULE_LABEL = {
  startup: "Startup",
  authentication: "Authentication",
  calendar: "Calendar",
  patients: "Patients",
  payments: "Payments",
  recalls: "Recalls",
  settings: "Settings",
  synchronization: "Synchronization",
};

/** Exact definitions. Every usage figure on screen is computed with these. */
export const USAGE_DEFINITIONS = {
  activeUser:
    "A pseudonymous user identifier that produced at least one application session in the period. Identifiers are generated per installation and never resolved to a person.",
  activeDevice: "A registered device that reported at least one session in the period, counted once regardless of session count.",
  session:
    "The interval between application foreground entry and the last recorded activity before backgrounding or termination. Intervals longer than 30 minutes of inactivity start a new session.",
  featureUsage: "A screen or module opened at least once during a session. Repeated visits inside one session count once.",
  offlineUsage: "A session in which at least one request was served from the local SQLite database while the device reported no connectivity.",
  exclusion: "No keystrokes, screen recordings, screenshots, entered text, patient search terms, clinical activity or per-employee measurement is collected.",
};

export const TELEMETRY_SOURCE_STATE = { HEALTHY: "healthy", DEGRADED: "degraded", STALLED: "stalled", SILENT: "silent" };

export const TELEMETRY_SOURCE_STATE_LABEL = { healthy: "Healthy", degraded: "Degraded", stalled: "Stalled", silent: "No data" };

export const TELEMETRY_ISSUE = {
  BACKLOG: "ingestion_backlog",
  DUPLICATE: "duplicate_delivery",
  DELAYED: "delayed_delivery",
  OUT_OF_ORDER: "out_of_order",
  SCHEMA: "unsupported_schema",
  PARTIAL: "partial_ingestion",
  OUTAGE: "ingestion_outage",
  CLOCK_SKEW: "clock_skew",
};

export const TELEMETRY_ISSUE_LABEL = {
  ingestion_backlog: "Ingestion backlog",
  duplicate_delivery: "Duplicate delivery",
  delayed_delivery: "Delayed delivery",
  out_of_order: "Out-of-order events",
  unsupported_schema: "Unsupported schema version",
  partial_ingestion: "Partial ingestion failure",
  ingestion_outage: "Ingestion outage",
  clock_skew: "Source clock discrepancy",
};

export const TELEMETRY_PIPELINE_STATE = { HEALTHY: "healthy", DEGRADED: "degraded", UNAVAILABLE: "unavailable" };

// ---------------------------------------------------------------------------
// Phase 3 — database diagnostics and dependencies
// ---------------------------------------------------------------------------

export const CONTENTION_TYPE = {
  BLOCKING: "blocking",
  LOCK_WAIT: "lock_wait",
  DEADLOCK: "deadlock",
  LONG_TRANSACTION: "long_transaction",
  POOL_EXHAUSTION: "pool_exhaustion",
  TIMEOUT: "timeout",
};

export const CONTENTION_TYPE_LABEL = {
  blocking: "Blocking operation",
  lock_wait: "Lock wait",
  deadlock: "Deadlock",
  long_transaction: "Long-running transaction",
  pool_exhaustion: "Connection pool exhaustion",
  timeout: "Query timeout",
};

export const QUERY_CATEGORY = { READ: "read", WRITE: "write", BATCH: "batch", MAINTENANCE: "maintenance" };

export const QUERY_CATEGORY_LABEL = { read: "Read", write: "Write", batch: "Batch", maintenance: "Maintenance" };

/** Normalized query fingerprints. Raw SQL text is never part of the contract. */
export const QUERY_FINGERPRINTS = [
  { fingerprint: "q_appointments_by_range", operation: "appointments.by_range", category: "read", table: "Appointments", component: COMPONENT.REMOTE_DATABASE },
  { fingerprint: "q_appointments_upsert", operation: "appointments.upsert_batch", category: "batch", table: "Appointments", component: COMPONENT.REMOTE_DATABASE },
  { fingerprint: "q_patients_search", operation: "patients.search", category: "read", table: "Patients", component: COMPONENT.REMOTE_DATABASE },
  { fingerprint: "q_patient_update", operation: "patients.update", category: "write", table: "Patients", component: COMPONENT.REMOTE_DATABASE },
  { fingerprint: "q_payments_insert", operation: "payments.insert", category: "write", table: "Payments", component: COMPONENT.REMOTE_DATABASE },
  { fingerprint: "q_payments_summary", operation: "payments.daily_summary", category: "read", table: "Payments", component: COMPONENT.REMOTE_DATABASE },
  { fingerprint: "q_recalls_due", operation: "recalls.due", category: "read", table: "Recalls", component: COMPONENT.REMOTE_DATABASE },
  { fingerprint: "q_outbox_select", operation: "outbox.claim_batch", category: "read", table: "CoreOutbox", component: COMPONENT.CORE_DB },
  { fingerprint: "q_core_merge", operation: "core.merge_batch", category: "batch", table: "CorePatients", component: COMPONENT.CORE_DB },
  { fingerprint: "q_core_ack", operation: "core.acknowledge", category: "write", table: "CoreOutbox", component: COMPONENT.CORE_DB },
  { fingerprint: "q_sqlite_appointments", operation: "sqlite.appointments", category: "read", table: "appointments", component: SPAN_COMPONENT.MOBILE_DB },
  { fingerprint: "q_sqlite_outbox", operation: "sqlite.outbox_write", category: "write", table: "sync_outbox", component: SPAN_COMPONENT.MOBILE_DB },
];

/** Observed component-to-component communication. */
export const DEPENDENCY_PAIRS = [
  { from: SPAN_COMPONENT.MOBILE_APP, to: SPAN_COMPONENT.MOBILE_DB, protocol: "In-process" },
  { from: SPAN_COMPONENT.MOBILE_APP, to: SPAN_COMPONENT.BACKEND_API, protocol: "HTTPS" },
  { from: SPAN_COMPONENT.BACKEND_API, to: SPAN_COMPONENT.REMOTE_DB, protocol: "TDS" },
  { from: SPAN_COMPONENT.BACKEND_API, to: SPAN_COMPONENT.SYNC_ENGINE, protocol: "In-process" },
  { from: SPAN_COMPONENT.SYNC_ENGINE, to: SPAN_COMPONENT.REMOTE_DB, protocol: "TDS" },
  { from: SPAN_COMPONENT.WINDOWS_SERVICE, to: SPAN_COMPONENT.BACKEND_API, protocol: "HTTPS" },
  { from: SPAN_COMPONENT.WINDOWS_SERVICE, to: SPAN_COMPONENT.CORE_DB, protocol: "TDS" },
];

export const CAUSALITY = {
  CONFIRMED_FAILURE: "confirmed_failure",
  CORRELATED_EVENT: "correlated_event",
  CONTRIBUTING_FACTOR: "contributing_factor",
  UNKNOWN_CAUSE: "unknown_cause",
};

export const CAUSALITY_LABEL = {
  confirmed_failure: "Confirmed failure",
  correlated_event: "Correlated event",
  contributing_factor: "Potential contributing factor",
  unknown_cause: "Unknown cause",
};

export const CAUSALITY_DESCRIPTION = {
  confirmed_failure: "Observed directly in the failing component's own telemetry.",
  correlated_event: "Happened at the same time. Correlation is not proof of causation.",
  contributing_factor: "Plausibly contributed, but not demonstrated as the cause.",
  unknown_cause: "No evidence identifies a cause.",
};

export const ADVANCED_LIMITS = {
  traces: 220,
  spansPerTrace: 80,
  workflows: 40,
  crashReports: 400,
  regressions: 80,
  queryAggregates: 220,
  contentionEvents: 200,
  renderingSamples: 400,
  resourceSamples: 300,
  featureSamples: 400,
  telemetryPoints: 240,
  usageDays: 14,
  tracesPerTick: 4,
  crashReportsPerTick: 2,
};

/** Phase 3 simulation scenarios. */
export const ADVANCED_SCENARIOS = [
  { key: "slow_distributed_request", label: "Slow distributed request", description: "One operation slows across every participating component.", group: "tracing" },
  { key: "failed_database_span", label: "Failed database span", description: "A database span fails inside an otherwise healthy request.", group: "tracing" },
  { key: "incomplete_distributed_trace", label: "Incomplete distributed trace", description: "Sampling drops spans; the trace is marked partially captured.", group: "tracing" },
  { key: "parallel_span_execution", label: "Parallel span execution", description: "Entity batches process concurrently; total duration is not the sum of spans.", group: "tracing" },
  { key: "native_android_crash", label: "Native Android crash", description: "A native exception repeats across Android devices.", group: "crash" },
  { key: "native_ios_crash", label: "Native iOS crash", description: "A watchdog termination repeats across iOS devices.", group: "crash" },
  { key: "delayed_crash_report", label: "Delayed crash report", description: "Crashes upload only on the next launch, hours after the event.", group: "crash" },
  { key: "unsymbolicated_crash", label: "Unsymbolicated crash", description: "Crash groups arrive without usable symbols.", group: "crash" },
  { key: "release_crash_increase", label: "Release-specific crash increase", description: "One release crashes far more often than its predecessor.", group: "crash" },
  { key: "memory_pressure", label: "Memory pressure event", description: "Process memory climbs and terminations follow pressure warnings.", group: "performance" },
  { key: "calendar_scroll_regression", label: "Calendar scrolling regression", description: "Calendar rendering and scrolling degrade under appointment density.", group: "performance" },
  { key: "startup_regression", label: "Application startup regression", description: "Cold and warm startup durations climb for one release.", group: "performance" },
  { key: "database_blocking", label: "Database blocking", description: "Blocking chains hold locks and stretch transaction duration.", group: "database" },
  { key: "connection_pool_exhaustion", label: "Connection pool exhaustion", description: "The pool saturates and requests queue for a connection.", group: "database" },
  { key: "query_performance_regression", label: "Query performance regression", description: "One normalized query slows across every execution.", group: "database" },
  { key: "api_latency_after_deployment", label: "API latency after deployment", description: "Latency rises for the release that was just deployed.", group: "release" },
  { key: "service_version_sync_failure", label: "Service-version synchronization failure", description: "One Windows service version fails to synchronize.", group: "release" },
  { key: "adoption_increase", label: "Increased application adoption", description: "A large share of devices moves to the newest release.", group: "release" },
  { key: "telemetry_backlog", label: "Telemetry ingestion backlog", description: "The pipeline falls behind; delivery is delayed but not lost.", group: "telemetry" },
  { key: "duplicate_telemetry", label: "Duplicate telemetry delivery", description: "The same events are delivered more than once.", group: "telemetry" },
  { key: "delayed_telemetry", label: "Delayed telemetry delivery", description: "Delivery delay grows while events keep arriving.", group: "telemetry" },
  { key: "telemetry_outage", label: "Telemetry ingestion outage", description: "The pipeline stops accepting events; components must not be marked stopped.", group: "telemetry" },
  { key: "out_of_order_events", label: "Out-of-order events", description: "Events arrive out of sequence with skewed source clocks.", group: "telemetry" },
  { key: "insufficient_samples", label: "Insufficient metric samples", description: "Too few samples for a verdict on performance and regressions.", group: "telemetry" },
  { key: "phase3_concurrent_failures", label: "Multiple concurrent advanced failures", description: "Crashes, a slow trace, a blocking database and a pipeline backlog at once.", group: "incident" },
];

/**
 * @typedef {Object} TraceSpan
 * @property {string} spanId
 * @property {string|null} parentSpanId
 * @property {string} operation
 * @property {string} component
 * @property {number} startOffsetMs
 * @property {number} durationMs
 * @property {string} status
 * @property {string|null} errorCode
 * @property {Object<string, string|number>} attributes   allowlisted only
 */

/**
 * @typedef {Object} DistributedTrace
 * @property {string} traceId
 * @property {string} operationKey
 * @property {string} operation
 * @property {string} kind            request | workflow
 * @property {string} originComponent
 * @property {string|null} customerId
 * @property {string|null} deviceId
 * @property {number} startedAt
 * @property {number} durationMs      max span end, never the sum of spans
 * @property {string} status
 * @property {TraceSpan[]} spans
 * @property {number} spanCount
 * @property {number} failedSpans
 * @property {string[]} components
 * @property {string[]} errorCodes
 * @property {string|null} appVersion
 * @property {boolean} sampled
 * @property {string|null} correlationId
 * @property {string|null} workflowId
 */

/**
 * @typedef {Object} ServiceDependency
 * @property {string} from
 * @property {string} to
 * @property {string} protocol
 * @property {number} requestVolume
 * @property {number} latencyP95
 * @property {number|null} errorRate
 * @property {boolean} observed
 */

/**
 * @typedef {Object} CrashReport
 * @property {string} id
 * @property {string} fingerprint
 * @property {string} category
 * @property {string} platform
 * @property {string} message           sanitized
 * @property {string} deviceId
 * @property {string} deviceModel
 * @property {string} osVersion
 * @property {string} appVersion
 * @property {string} build
 * @property {string} releaseId
 * @property {string} sessionId
 * @property {string|null} thread
 * @property {string} symbolication
 * @property {Array<{module: string, symbol: string, offset: number, inApp: boolean}>} stack
 * @property {DiagnosticBreadcrumb[]} breadcrumbs
 * @property {{memoryMb: number, peakMb: number, pressure: boolean}} memory
 * @property {number} occurredAt
 * @property {number|null} reportedAt   null until the next launch uploads it
 * @property {string|null} correlationId
 */

/**
 * @typedef {Object} CrashGroup
 * @property {string} id               stable fingerprint
 * @property {string} category
 * @property {string} message
 * @property {string} severity
 * @property {number} firstAt
 * @property {number} lastAt
 * @property {number} occurrences
 * @property {number} deviceCount
 * @property {string[]} appVersions
 * @property {string[]} osVersions
 * @property {string[]} deviceModels
 * @property {string} symbolication
 * @property {string|null} releaseId
 * @property {string[]} eventIds
 * @property {string[]} platforms
 */

/**
 * @typedef {Object} DiagnosticBreadcrumb
 * @property {string} category
 * @property {string} name
 * @property {number} at
 * @property {Object<string, string|number|boolean>} data   allowlisted fields only
 */

/**
 * @typedef {Object} RenderingPerformanceSample
 * @property {string} id
 * @property {string} platform
 * @property {string} appVersion
 * @property {string} deviceId
 * @property {number} refreshRateHz
 * @property {number} fps
 * @property {number} frameDurationMs
 * @property {number} slowFrames
 * @property {number} droppedFrames
 * @property {number} frozenFrames
 * @property {number} mainThreadStallMs
 * @property {number} jsThreadStallMs
 * @property {number} freezes
 * @property {string} module
 * @property {number} occurredAt
 */

/**
 * @typedef {Object} ResourceUsageSample
 * @property {string} id
 * @property {string} platform
 * @property {string} appVersion
 * @property {string} deviceId
 * @property {number} memoryMb
 * @property {number} peakMemoryMb
 * @property {number} cpuPct
 * @property {boolean} pressure
 * @property {boolean} terminated
 * @property {number} occurredAt
 */

/**
 * @typedef {Object} QueryPerformanceAggregate
 * @property {string} fingerprint
 * @property {string} operation
 * @property {string} category
 * @property {string} table
 * @property {string} instanceId
 * @property {string} engine
 * @property {string} component
 * @property {number} executions
 * @property {number} avgDurationMs
 * @property {number} p50
 * @property {number} p95
 * @property {number} p99
 * @property {number} maxDurationMs
 * @property {number} failures
 * @property {number} timeouts
 * @property {number} totalDurationMs
 * @property {number} lastSeenAt
 * @property {number} samples
 */

/**
 * @typedef {Object} DatabaseContentionEvent
 * @property {string} id
 * @property {string} instanceId
 * @property {string} engine
 * @property {string} type
 * @property {number} durationMs
 * @property {number} waitMs
 * @property {string|null} fingerprint
 * @property {string|null} customerId
 * @property {number} occurredAt
 */

/**
 * @typedef {Object} Release
 * @property {string} id
 * @property {string} component
 * @property {string} version
 * @property {string} build
 * @property {number|null} releasedAt
 * @property {number} firstObservedAt
 * @property {string} status
 * @property {number} reportingCount
 * @property {number|null} adoptionPct
 * @property {number|null} errorRate
 * @property {number|null} syncSuccessRate
 * @property {number|null} crashFreeSessions
 * @property {number|null} startupP95
 * @property {string[]} knownRegressions
 */

/**
 * @typedef {Object} ReleaseHealthMetrics
 * @property {string} releaseId
 * @property {number} samples
 * @property {number|null} errorRate
 * @property {number|null} crashFreeSessions
 * @property {number|null} startupP95
 * @property {number|null} syncDurationP95
 * @property {number|null} apiLatencyP95
 */

/**
 * @typedef {Object} PerformanceRegression
 * @property {string} id
 * @property {string} metric
 * @property {string} component
 * @property {string} state
 * @property {number|null} baseline
 * @property {number|null} observed
 * @property {number|null} absoluteChange
 * @property {number|null} percentageChange
 * @property {number} detectedAt
 * @property {string} evaluationPeriod
 * @property {number} sampleSize
 * @property {number} minSamples
 * @property {string|null} releaseId
 * @property {string[]} evidence
 * @property {string} method
 * @property {string[]} relatedEventIds
 */

/**
 * @typedef {Object} UsageMetric
 * @property {number} t
 * @property {number} activeUsers
 * @property {number} activeDevices
 * @property {number} sessions
 * @property {number} launches
 * @property {number} offlineSessions
 * @property {number} durationMs
 */

/**
 * @typedef {Object} TelemetryIngestionMetrics
 * @property {number} t
 * @property {number} accepted
 * @property {number} rejected
 * @property {number} dropped
 * @property {number} duplicate
 * @property {number} backlog
 * @property {number} latencyMs
 * @property {number} deliveryDelayMs
 * @property {number} eventsPerSecond
 */

/**
 * @typedef {Object} TelemetrySourceHealth
 * @property {string} key
 * @property {string} label
 * @property {number|null} lastReceivedAt
 * @property {number} eventsPerSecond
 * @property {number} accepted
 * @property {number} rejected
 * @property {number} dropped
 * @property {number} duplicate
 * @property {number} latencyMs
 * @property {number} deliveryDelayMs
 * @property {number} samplingRate
 * @property {number} schemaIssues
 * @property {number} clockSkewMs
 * @property {string} state
 * @property {number} coveragePct
 */

// Phase 3 scenarios join the same registry the console lists and the engine
// triggers, so there is one scenario vocabulary rather than two.
SCENARIOS.push(...ADVANCED_SCENARIOS);