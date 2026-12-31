# Data Contracts — Dentrooper 360 Monitor

Authoritative record shapes, enums, identifiers and provenance. Source of truth in code: `frontend/src/lib/monitoring/contracts.js`, `frontend/src/lib/monitoring/metric-catalog.js`, `frontend/src/lib/monitoring/views/*.js`.

Conventions used throughout:

- Timestamps are epoch milliseconds (UTC). Durations are milliseconds.
- Identifiers are opaque strings with synthetic prefixes: `cust_` clinic, `svc_` service instance, `dev_` device, `acct_` account, `trc_` trace, `spn_` span, `evt_` event, `log_` log record, `inc_` incident, `rel_` release, `grp_` error/crash group.
- `null` always means unknown or not applicable; `0` is a measured zero. The two are never conflated.
- Lists return the pagination envelope `{ items, total, page, pageCount, pageSize }`.
- Every view model carries the telemetry block below.

## 1. Common blocks

### Telemetry block

| Field | Type | Null | Meaning |
| --- | --- | --- | --- |
| `lastTelemetryAt` | number (epoch ms) | no | Time of the last received sample |
| `ageMs` | number | no | now − lastTelemetryAt |
| `stale` | boolean | no | ageMs > staleAfterMs (default 180 000 ms) |
| `paused` | boolean | no | Simulation paused (mock only; production: false) |
| `scenarioKey` | string | yes | Active simulated scenario (mock only; production: null) |

When `stale` is true, health states resolve to `unknown` and the UI shows a delayed-telemetry indicator.

### Health and severity

- `HEALTH`: `healthy`, `degraded`, `unhealthy`, `unreachable`, `unknown` (`HEALTH_LABEL`, `HEALTH_ORDER`).
- `SEVERITY`: `debug`, `information`, `warning`, `error`, `critical` (`SEVERITY_LABEL`, `SEVERITY_ORDER`).
- Health and severity are independent: a healthy component can still emit a warning event.
- `INCIDENT_STATUS`: `open`, `resolved`.

### Time ranges

`TIME_RANGES` = `1h` (1 min buckets), `6h` (5 min), `24h` (15 min, default), `7d` (120 min), `30d` (360 min).

### Components

`COMPONENT` = `backend_api`, `remote_database`, `sync_engine`, `windows_service`, `mobile_app`, `auth_service`, `outbox_queue`.

### Buffer limits (mock only)

`BUFFER_LIMITS`: apiRequests 600, systemLogs 900, mobileErrors 400, mobilePerf 300, networkSamples 300, licenseValidations 300, databaseSamples 300. Engine buffers: 300 events, 200 audit records, 200 sync executions, 400 outbox rows per queue, 40 incidents.

## 2. Authentication audit

The Dentrooper 360 backend stores authentication events in an append-only audit table. **Verified source fields** (preserved verbatim, never overwritten):

| Audit column | Record field | Type | Null |
| --- | --- | --- | --- |
| `Id` | `id` | string (UUID) | no |
| `EventType` | `eventType` | string | no |
| `OccurredAt` | `occurredAt` | number (UTC ms) | no |
| `ProviderId` | `providerId` | string | yes |
| `AccountId` | `accountId` | string | yes |
| `CustomerId` | `customerId` | string | yes |
| `FromCustomerId` | `fromCustomerId` | string | yes |
| `ToCustomerId` | `toCustomerId` | string | yes |
| `DeviceId` | `deviceId` | string | yes |
| `SessionId` | `sessionId` | string | yes |
| `Succeeded` | `succeeded` | boolean | no |
| `FailureReason` | `failureReason` | string | yes |
| `IpAddress` | `ipAddress` | string | yes |
| `MetadataJson` | `metadata` | object | yes |

**Derived monitoring fields** (`AUDIT_DERIVED_FIELDS`, additive, under `record.derived`): `category`, `severity`, `risk`, `failureReasonLabel`, `weight`. Table presentation adds `elevated` and `displaySeverity`.

`AUTH_EVENT_REGISTRY` defines 21 supported event types with label, category (`session`, `token`, `pairing`, `clinic_switch`, `account`), outcome, default severity, risk (`none`, `low`, `medium`, `high`) and `securityRelevant`. `AUTH_RESERVED_EVENT_TYPES` models role/permission categories for future events. `AUTH_FAILURE_REASON` is a closed allowlist.

## 3. Synchronization

`SYNC_DIRECTION`: `core_push`, `core_pull`, `mobile_push`, `mobile_pull`, `core_ack`.
`SYNC_STATUS`: `success`, `partial`, `failed`, `running`.
`SYNC_ENTITY_REGISTRY`: 17 entities with Core table names (`SYNC_ENTITIES`).

Execution record:

- **Reported today** (`SYNC_RUN_SOURCE_FIELDS`): `syncRunId`, `customerId`, `tenantCode`, `status`, `startedAt`, `completedAt`, `durationMs`, `createdCount`, `updatedCount`, `deletedCount`, `failedCount`, `errorMessage`.
- **Extensions requiring instrumentation** (`SYNC_RUN_EXTENSION_FIELDS`): `direction`, `batchIds[]`, `entityResults[]`, `retryCount`, `conflictCount`, `correlationId`.
- Derived: `stuck` (running beyond the stall threshold), `status` classification.

## 4. Outbox queues

`OUTBOX_KIND`: remote, core. `REMOTE_OUTBOX_STATUS`, `CORE_OUTBOX_STATUS`, `OUTBOX_STATUSES`, `OUTBOX_TERMINAL_STATUSES`, `OUTBOX_OPERATION` (`insert`, `update`, `delete`). `outboxSupportsStatus(kind)` distinguishes engines that report a status from those that only report pending rows.

Row fields: `outboxId`, `kind`, `customerId`, `entityType`, `operation`, `status`, `attempts`, `createdAt`, `lastAttemptAt`, `errorCode`, `correlationId`.

## 5. Windows services

Service record: `id`, `customerId`, `hostname`, `version`, `state`, `lastHeartbeatAt`, `licenseStatus`, `pendingRecords`, `lastSyncAt`, `signals`. `SERVICE_SIGNAL_SOURCE` marks which fields come from the service's own heartbeat versus extensions. `LICENSE_STATUS`, `LICENSE_FAILURE_REASON` mirror the service's license evaluation.

## 6. Backend API

`API_SOURCE`: `mobile_app`, `sync_engine`, `windows_service`, `internal`. `HTTP_CLASS`: 2xx/3xx/4xx/5xx classification with `HTTP_CLASS_LABEL`. `HTTP_METHODS` and `API_ENDPOINT_REGISTRY` (18 synthetic endpoints with route, method, source).

Request sample: `id`, `route`, `method`, `statusCode`, `httpClass`, `source`, `customerId`, `deviceId`, `durationMs`, `requestBytes`, `responseBytes`, `timestamp`, `errorCode`, `correlationId`.

Runtime sample: `memoryMb`, `cpuPct`, `heapMb`, `gcPauseMs`, `threadPoolPct`, `uptimeMs`, `version`, `concurrentRequests`.

## 7. Databases

`DB_ENGINE`: `remote_sqlserver`, `core_sqlserver`, `mobile_sqlite`. `DB_METRIC` (19 metrics) with `DB_METRIC_LABEL`, `DB_METRIC_UNAVAILABLE`, `DB_METRIC_SUPPORT` per engine. Core SQL Server capabilities are limited by the engine and are reported as `unsupported` or `unavailable`, never as zero. `MIGRATION_STATUS`, `BACKUP_STATUS`.

## 8. Mobile application

`MOBILE_ERROR_CATEGORY` (with `MOBILE_ERROR_CATEGORY_LABEL`, `MOBILE_ERROR_TEMPLATES`), `MOBILE_PERF_METRIC` (startup, frame, memory, network), `NETWORK_TYPE`, `NETWORK_OUTCOME`, `MOBILE_ERROR_GROUP` fields: `fingerprint`, `title`, `category`, `count`, `affectedDevices`, `affectedVersions`, `firstSeenAt`, `lastSeenAt`, `state`.

## 9. Devices and licensing

Device record: `id`, `customerId`, `clinicIds[]`, `model`, `platform`, `osVersion`, `appVersion`, `pairingState`, `sessionValid`, `reporting`, `lastTelemetryAt`, `lastActiveAt`, `offline`.
`DEVICE_REPORTING`: `active`, `idle`, `silent`, `never_reported` (`DEVICE_REPORTING_LABEL`, `DEVICE_REPORTING_THRESHOLDS`). `DEVICE_MODELS`.
Licensing: `LICENSE_ELIGIBILITY` (`eligible`, `ineligible`, `unknown`), `LICENSE_PRODUCT`, expiration is explicitly not reported by the service (`expirationAvailable: false`).

## 10. Logs and live events

`LOG_SOURCE_REGISTRY` (9 sources, `LOG_SOURCE_LABEL`, `LOG_SOURCE_KEYS`). Log record: `id`, `timestamp`, `level`, `source`, `component`, `customerId`, `instanceId`, `message`, `metadata` (sanitized allowlist), `correlationId`.
Live event: `id`, `schemaVersion`, `timestamp`, `receivedAt`, `source`, `component`, `instanceId`, `customerId`, `severity`, `eventType`, `correlationId`, `durationMs`, `errorCode`, `incidentId` (incident.detected / incident.resolved only), `metadata`, `message`. `EVENT_TYPE` is the closed list.

## 11. Phase 3 records

### Traces

`TRACE_STATUS` (ok, error, incomplete), `TRACE_KIND`, `SPAN_STATUS`, `SPAN_COMPONENT` (7 components), `TRACE_OPERATIONS`, `TRACE_SORT_KEYS`, `SPAN_ATTRIBUTE_ALLOWLIST` (sanitized attribute keys only).
Trace: `traceId`, `operation`, `rootComponent`, `customerId`, `deviceId`, `startedAt`, `durationMs` (wall-clock: latest span end − earliest span start), `status`, `spanCount`, `componentCount`, `failedSpanCount`, `errorCodes[]`, `sampled`.
Span: `spanId`, `parentSpanId` (nullable; null parent with non-root span means incomplete), `name`, `component`, `startedAt`, `durationMs`, `status`, `attributes`.

### Crashes

`CRASH_CATEGORY`, `SYMBOLICATION_STATUS` (`symbolicated`, `partial`, `unsymbolicated`), `BREADCRUMB_CATEGORY`, `BREADCRUMB_FIELDS`, `CRASH_SORT_KEYS`.
Crash report: `id`, `groupId`, `fingerprint`, `occurredAt`, `uploadedAt` (may be later than occurredAt for delayed uploads), `appVersion`, `platform`, `deviceId`, `customerId`, `category`, `exceptionType`, `message` (sanitized), `stackFrames[]`, `breadcrumbs[]`, `symbolication`, `sessionId`.

### Releases and regressions

`RELEASE_COMPONENT` (mobile_app, backend_api, windows_service), `RELEASE_STATUS` (current, previous, retired), `REGRESSION_METRIC` (11), `REGRESSION_RULES`, `DETECTION_METHOD` (`threshold_shift`, `insufficient_samples`), `REGRESSION_STATE`.
Release: `id`, `component`, `version`, `releasedAt`, `firstObservedAt`, `status`, `reportingCount`, `adoptionPct`, `crashFreeSessions`, `errorRate`, `apiLatencyP95`, `startupP95`, `syncDurationP95`, `syncSuccessRate`, `regressions[]`.
Regression: `id`, `metric`, `component`, `baseline`, `observed`, `sampleSize`, `minSamples`, `method`, `state`, `releaseId`, `evaluationPeriod`, `evidence[]`, `relatedEventIds[]`.

### Usage analytics

`USAGE_MODULE` (with labels). Daily aggregate: `t`, `activeUsers`, `activeDevices`, `sessions`, `launches`, `offlineSessions`, `averageSessionMs`, `byPlatform`, `modules{}`, `screens{}`. Pseudonymous identifiers only; `USAGE_DEFINITIONS` ships metric definitions with the figures.

### Telemetry pipeline

`TELEMETRY_SOURCE_STATE` (healthy, degraded, stalled, silent), `TELEMETRY_ISSUE`, `TELEMETRY_PIPELINE_STATE` (healthy, degraded, unavailable). Source record: `key`, `label`, `state`, `lastReceivedAt`, `expectedIntervalSeconds`, `backlog`, `coveragePct`, `sampled`.

## 12. Provider operation map

See `API_SPECIFICATION.md` §2 for the complete read surface. Every provider operation in `frontend/src/lib/monitoring/provider.js` maps 1:1 to one HTTP endpoint and returns the view model described in §11 and in the module views.
