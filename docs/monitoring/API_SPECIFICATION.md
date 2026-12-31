# API Specification — Dentrooper 360 Monitoring API (proposed)

Contract for a separate backend implementer. It mirrors `frontend/src/lib/monitoring/provider.js` 1:1 so the HTTP provider can replace the mock without component changes. Base path: `/api/monitoring/v1`. All timestamps are epoch milliseconds (UTC). All responses are JSON.

Authentication: `Authorization: Bearer <token>` on every request; 401 when missing/invalid, 403 when the caller is not an authorized internal user. CORS restricted to the console origin.

## 1. Conventions

### Common query parameters

| Param | Type | Default | Applies to |
| --- | --- | --- | --- |
| `rangeKey` | `1h\|6h\|24h\|7d\|30d` | `24h` | all time-based reads |
| `customerId` | string | none | clinic scope |
| `filters` | JSON object (URL-encoded) or individual params | `{}` | module-specific |
| `sort` | `<key>:<asc\|desc>` | module default | list reads |
| `page` | integer ≥ 1 | 1 | list reads |
| `pageSize` | integer (module max) | module default | list reads |
| `staleAfterMs` | integer | 180000 | all reads |

### Pagination envelope

```json
{ "items": [], "total": 128, "page": 2, "pageCount": 11, "pageSize": 12 }
```

### Telemetry block (present on every view response)

```json
{ "lastTelemetryAt": 1767225600000, "ageMs": 4200, "stale": false, "paused": false, "scenarioKey": null }
```

Production `paused` is always `false` and `scenarioKey` is always `null`.

### Error responses

```json
{ "error": { "code": "INVALID_PARAMETER", "message": "rangeKey must be one of 1h,6h,24h,7d,30d", "field": "rangeKey" } }
```

| HTTP | Code | Meaning |
| --- | --- | --- |
| 400 | `INVALID_PARAMETER` | Unknown parameter, bad enum, page < 1 |
| 401 | `UNAUTHENTICATED` | Missing/invalid token |
| 403 | `FORBIDDEN` | Caller not authorized |
| 404 | `NOT_FOUND` | Detail record does not exist (detail endpoints return 404; provider returns `null`) |
| 429 | `RATE_LIMITED` | Too many requests (Retry-After header) |
| 500 | `INTERNAL` | Unexpected failure |
| 503 | `SOURCE_UNAVAILABLE` | Underlying telemetry store unavailable; response must not be interpreted as healthy |

### Time-series aggregation

Series endpoints return `{ "series": [{ "t": 1767225600000, "value": 12 }], "bucketMinutes": 15 }` or multi-series arrays as shown per module. Bucket size is fixed per `rangeKey` (1h→1, 6h→5, 24h→15, 7d→120, 30d→360 minutes). Aggregation is applied per metric (`sum` or `avg` or bucket percentile) as defined in `METRIC_DEFINITIONS.md`.

## 2. Endpoint index (provider operation → HTTP)

| Provider op | Method & path |
| --- | --- |
| `getOverview` | `GET /overview` |
| `getIncidents` | `GET /incidents` |
| `getIncidentDetail` | `GET /incidents/{incidentId}` |
| `getAuthAudit` | `GET /auth-audit` |
| `getAuthEventDetail` | `GET /auth-audit/{recordId}` |
| `getSyncMonitor` | `GET /synchronization` |
| `getSyncExecutionDetail` | `GET /synchronization/executions/{executionId}` |
| `getOutboxMonitor` | `GET /outbox` |
| `getServicesMonitor` | `GET /windows-services` |
| `getServiceDetail` | `GET /windows-services/{serviceId}` |
| `getClinicsMonitor` | `GET /clinics` |
| `getClinicDetail` | `GET /clinics/{customerId}` |
| `getLiveEvents` | `GET /live-events` |
| `getEventDetail` | `GET /live-events/{eventId}` |
| `getApiMonitor` | `GET /backend-api` |
| `getEndpointDetail` | `GET /backend-api/endpoints/{method}/{route}` |
| `getDatabaseMonitor` | `GET /databases` |
| `getDatabaseDetail` | `GET /databases/{instanceId}` |
| `getMobileMonitor` | `GET /mobile` |
| `getErrorGroupDetail` | `GET /mobile/errors/{groupId}` |
| `getDevicesMonitor` | `GET /devices` |
| `getDeviceDetail` | `GET /devices/{deviceId}` |
| `getLicensingMonitor` | `GET /licensing` |
| `getLicenseDetail` | `GET /licensing/{customerId}` |
| `getLogs` | `GET /logs` |
| `getLogDetail` | `GET /logs/{logId}` |
| `getInvestigation` | `GET /investigations/{kind}/{id}` (`kind` = clinic\|device\|request) |
| `getTraces` | `GET /traces` |
| `getTraceDetail` | `GET /traces/{traceId}` |
| `getDependencies` | `GET /dependencies` |
| `getCrashes` | `GET /crashes` |
| `getCrashDetail` | `GET /crashes/{groupId}` |
| `getReleases` | `GET /releases` |
| `getReleaseDetail` | `GET /releases/{releaseId}` |
| `getReleaseComparison` | `GET /releases/compare` |
| `getRegressions` | `GET /regressions` |
| `getUsage` | `GET /usage` |
| `getTelemetryHealth` | `GET /telemetry-health` |
| `getQueryPerformance` | `GET /databases/query-performance` |
| `getMobilePerformance` | `GET /mobile/performance` |

Live delivery: `GET /stream` (SSE; see §10).

## 3. Module contracts

### 3.1 Overview — `GET /overview`

Params: `rangeKey`, `customerId`. Response: `{ generatedAt, simulated, range, telemetry, health, kpis[], charts{api, sync, auth, services}, clinics[], services[], incidents[], activity{errors, security, syncFailures, liveEvents, systemEvents, unreachableServices}, kpis }`. KPI item: `{ id, label, display, value, unit, state, context, tooltip, href }`. Chart item: `{ t, ...series }`.

### 3.2 Incidents — `GET /incidents`

Params: `rangeKey`, `customerId`, `status`, `severity`, `component`, `search`, `sort` (`startedAt`, `severity`, `status`, `component`), `page`, `pageSize`.
Response: `{ generatedAt, simulated, range, scope, telemetry, kpis[], summary{total, open, resolved, criticalOpen, openShare, meanResolutionMs}, incidents: {items[{ id, title, summary, severity, severityLabel, component, componentLabel, customerId, status, statusLabel, startedAt, resolvedAt, durationMs, detectedBy, detectedByLabel, signal, eventCount }], total, page, pageCount, pageSize}, facets{status[], severity[], component[]} }`.

`GET /incidents/{incidentId}` → `{ incident, events[{ id, timestamp, eventType, severity, component, message, correlationId }] }` or 404.

### 3.3 Authentication audit — `GET /auth-audit`

Filters: `eventTypes[]`, `severities[]`, `succeeded`, `providerId`, `failureReason`, `search`. Sort: `occurredAt` (default desc), `eventType`, `severity`, `clinic`.
Response: `{ generatedAt, simulated, range, scope, telemetry, kpis[], summary{total, loginFailureRate, tokenReuse, lockouts, unauthorized, elevatedClinics, failureReasons[], byProvider[]}, clinics[], events: envelope, facets }`. Each event keeps the audit source fields verbatim plus `derived`.

`GET /auth-audit/{recordId}` → `{ record, related[] }`.

### 3.4 Synchronization — `GET /synchronization`

Filters: `statuses[]`, `directions[]`, `entityTypes[]`, `search`. Sort: `startedAt` (default desc), `durationMs`, `status`.
Response: `{ generatedAt, simulated, range, scope, telemetry, kpis[], summary{executions, succeeded, partial, failed, successRate, records{created, updated, deleted, failed}, retries, conflicts}, charts{trend, directions, records}, clinics[], delayedClinics[], running[], executions: envelope, facets }`.

`GET /synchronization/executions/{executionId}` → `{ execution, related[], events[] }`.

### 3.5 Outbox — `GET /outbox`

Params: `remoteSort`, `coreSort`, `remotePage`, `corePage`, `pageSize`, filters `status`, `operation`, `entityType`, `search`.
Response: `{ generatedAt, simulated, range, scope, telemetry, kpis[], summary, charts{depth, growth, byClinic}, remote: envelope, core: envelope, clinics[], facets }`.

### 3.6 Windows services — `GET /windows-services`

Filters: `states[]`, `search`. Sort: `hostname`, `state`, `lastHeartbeatAt`, `pendingRecords`. Response: `{ ..., kpis[], summary, charts{fleet, trend}, services: envelope, facets }`.
`GET /windows-services/{serviceId}` → `{ service, history, events[], clinic }`.

### 3.7 Clinics — `GET /clinics`

Filters: `health[]`, `region`, `search`. Sort: `name`, `health`, `pending`, `lastSyncAt`. Response: `{ ..., kpis[], clinics: envelope, facets }`.
`GET /clinics/{customerId}` → clinic dashboard `{ clinic, health, sync, outbox, services[], security, devices[], events[], telemetry }`.

### 3.8 Live events — `GET /live-events`

Filters: `severities[]`, `sources[]`, `eventType`, `minSeverity`, `customerId`, `search`. Response: `{ generatedAt, simulated, telemetry, events: envelope, correlationGroups[], facets }`.
`GET /live-events/{eventId}` → `{ event, related[] }`.

### 3.9 Backend API — `GET /backend-api`

Params: `rangeKey`, `customerId`, `endpointSort`, `endpointPage`, `requestFilters`, `requestPage`, `requestPageSize`.
Response: `{ generatedAt, simulated, range, scope, telemetry, kpis[], summary{requests, rps, successRate, clientErrorRate, serverErrorRate, rateLimited, exceptions, bytesIn, bytesOut, latency{p50, p95, p99}, concurrent}, runtime{version, uptimeMs, cpuPct, memoryMb, heapMb, gcPauseMs, threadPoolPct}, charts{traffic, latency, statusClasses, sources}, endpoints: envelope, requests: envelope, facets }`.
`GET /backend-api/endpoints/{method}/{route}` (route URL-encoded) → `{ endpoint, history[], requests[] }`.

### 3.10 Databases — `GET /databases`

Filters: `engines[]`, `search`. Response: `{ ..., kpis[], instances[], charts{latency, failures, connections}, mobileSqlite, facets }`. Each instance carries `metrics[]` with `{ key, label, value, unit, availability: "available"|"unavailable"|"unsupported" }`.
`GET /databases/{instanceId}` → `{ instance, metrics[], history[], events[] }`.
`GET /databases/query-performance` params `filters{engine, state, search}`, `sort` (`p95`, `calls`, `totalMs`), `page`, `pageSize` → `{ ..., queries: envelope, contention[] }`.

### 3.11 Mobile — `GET /mobile`

Params: `errorFilters{category, search}`, `errorPage`, `errorPageSize`, sort `startupP95`, `errors`, `version`. Response: `{ ..., kpis[], stability, performance{startupP50, startupP95, samples, sufficient}, network{outcomes, timeouts, offline}, errors: envelope, charts, facets }`.
`GET /mobile/errors/{groupId}` → `{ group, occurrences[], devices[], versions[] }`.
`GET /mobile/performance` params `rangeKey`, `platform` → `{ rendering[], resources[], features[], kpis[] }`.

### 3.12 Devices — `GET /devices`

Filters: `reporting[]`, `platform`, `customerId`, `search`. Sort: `lastTelemetryAt`, `name`, `appVersion`. Response: `{ ..., kpis[], devices: envelope, facets }`.
`GET /devices/{deviceId}` → `{ device, pairings[], sessions[], clinics[], events[] }`.

### 3.13 Licensing — `GET /licensing`

Filters: `eligibility`, `reason`, `search`. Sort: `name`, `evaluatedAt`. Response: `{ ..., kpis[], summary{clinics, eligible, ineligible, unknown, failures, validations, lastSuccessAt}, charts{eligibility, reasons, activity, byClinic}, clinics: envelope, records: envelope, facets }`.
`GET /licensing/{customerId}` → `{ customer, service, eligibility, failureReason, licensedCustomerId, productId, expiration{available:false, note}, history[], events[] }`.

### 3.14 Logs — `GET /logs`

Filters: `levels[]`, `sources[]`, `component`, `customerId`, `search`. Sort: `timestamp` (default desc), `level`. Response: `{ ..., logs: envelope, facets }`.
`GET /logs/{logId}` → `{ log, relatedEvents[] }`.

### 3.15 Investigation — `GET /investigations/{kind}/{id}`

Response: `{ kind, id, summary, links[], records{events, logs, traces, ...} }`.

### 3.16 Traces — `GET /traces`

Filters: `operations[]`, `components[]`, `statuses[]`, `minDurationMs`, `maxDurationMs`, `search`. Sort: `startedAt`, `durationMs`, `spanCount`. Response: `{ ..., kpis[], summary, traces: envelope, charts{duration, operations, components}, facets }`.
`GET /traces/{traceId}` → `{ trace, spans[], waterfall, coverage, gaps[], relatedEvents[], relatedLogs[] }`.
`GET /dependencies` params `rangeKey` → `{ nodes[], edges[{ from, to, calls, errorRate, p95 }] }`.

### 3.17 Crashes — `GET /crashes`

Filters: `categories[]`, `versions[]`, `symbolication`, `search`. Sort: `count`, `lastSeenAt`, `affectedDevices`. Response: `{ ..., kpis[], summary{crashFreeSessions, crashes, affectedDevices, delayedUploads, sessions}, groups: envelope, charts{trend, byVersion, byCategory}, facets }`.
`GET /crashes/{groupId}` → `{ group, reports[], stackFrames[], breadcrumbs[], symbolication }`.

### 3.18 Releases — `GET /releases`

Filters: `component`, `status`, `search`. Sort: `releasedAt`, `adoptionPct`. Response: `{ ..., kpis[], releases: envelope, charts{adoption, stability}, facets }`.
`GET /releases/{releaseId}` → `{ release, metrics, regressions[], history[] }`.
`GET /releases/compare` params `component`, `baselineId`, `currentId` → `{ component, baseline, current, metrics[{ key, label, baseline, current, deltaPct, sampleSize, sufficient }], regressions[] }`.
`GET /regressions` params `state`, `component` → `{ generatedAt, rows[{ id, metric, component, baseline, observed, sampleSize, minSamples, method, state, releaseId, evaluationPeriod, evidence[], relatedEventIds[] }], summary }`.

### 3.19 Usage — `GET /usage`

Params: filters `module`, `screen`. Response: `{ generatedAt, simulated, range, telemetry, kpis[], summary{dau, wau, mau, activeDevices, sessions, launches, offlineSessions, averageSessionMs}, charts{daily, platformMix, moduleMix, versionMix}, modules[], screens[], platforms[], versions[], clinics[], definitions }`.

### 3.20 Telemetry health — `GET /telemetry-health`

Response: `{ generatedAt, simulated, telemetry, state, available, caveat, kpis[], summary{sources, healthy, degraded, stalled, silentSources}, sources[{ key, label, state, lastReceivedAt, expectedIntervalSeconds, backlog, coveragePct, sampled }], issues[], charts[] }`.

### 3.21 Stream — `GET /stream` (SSE)

`text/event-stream`. Events: `event: snapshot` with data `{ version, generatedAt, stale, kinds: ["events","api","traces",...] }` emitted when new data is available; `event: heartbeat` every 15 s. Clients reconnect with `Last-Event-ID`. No payload data is sent over the stream — clients re-read the affected endpoints (the same contract the mock's snapshot subscription provides).

## 4. Filtering and sorting rules

- Filters are exact-match on enum/identifier fields; `search` is case-insensitive substring over the module's documented searchable fields.
- Arrays (`severities[]`) use OR within the array, AND across different filters.
- Unknown filter keys → 400 `INVALID_PARAMETER`.
- `page` is clamped to the last page; `pageCount` is `ceil(total / pageSize)` with minimum 1.

## 5. Time-series aggregation rules

- Buckets are aligned to UTC epoch boundaries of the bucket size.
- Empty buckets are omitted or returned with `value: null` (never `0`) — the client treats `null` as "no observation".
- Percentile series are computed per bucket from raw samples, then averaged for KPI display only when the definition says so.
- Availability/rates with zero observations return `null`, and health resolves to `unknown`.

## 6. Entity relationships

- `clinic (customerId)` → devices, services, sync executions, outbox rows, auth records, license evaluations, API requests (via source device), crashes, traces.
- `device (deviceId)` → clinic memberships, pairing records, sessions, telemetry presence, crash reports, traces, API requests.
- `traceId` → spans, related events/logs (via correlationId), related release (via app version).
- `correlationId` → events, logs, sync executions, API requests, outbox rows.
- `groupId` → crash reports or error occurrences.
- `releaseId` → regressions, crash/error/usage breakdowns by version.
- `incidentId` → incident.detected / incident.resolved events.
- `eventId` → related events sharing correlationId/component/time.

## 7. Example responses

### Overview KPI item

```json
{ "id": "api_availability", "label": "API availability", "display": "99.8%", "value": 99.8, "unit": "%", "state": "healthy", "context": "1,240 requests", "href": "/monitoring/backend-api" }
```

### API request sample

```json
{ "id": "req_0a91", "route": "/api/sync/push", "method": "POST", "statusCode": 200, "httpClass": "2xx", "source": "sync_engine", "customerId": "cust_meridian", "deviceId": null, "durationMs": 184, "requestBytes": 2048, "responseBytes": 512, "timestamp": 1767225600000, "errorCode": null, "correlationId": "cor_1f20" }
```

### Trace detail

```json
{
  "trace": { "traceId": "trc_0042", "operation": "sync.push", "rootComponent": "windows_service", "customerId": "cust_meridian", "deviceId": null, "startedAt": 1767225600000, "durationMs": 1420, "status": "ok", "spanCount": 9, "componentCount": 4, "failedSpanCount": 0, "errorCodes": [], "sampled": true },
  "spans": [
    { "spanId": "spn_1", "parentSpanId": null, "name": "sync.push", "component": "windows_service", "startedAt": 1767225600000, "durationMs": 1420, "status": "ok", "attributes": { "clinic.code": "MER", "batch.records": 48 } }
  ],
  "waterfall": [],
  "coverage": 0.94,
  "gaps": [{ "start": 1767225600600, "end": 1767225600680, "durationMs": 80 }],
  "relatedEvents": [],
  "relatedLogs": []
}
```

### Regression row

```json
{ "id": "reg_api_latency", "metric": "api_latency_p95", "component": "backend_api", "baseline": 312, "observed": 609, "sampleSize": 1842, "minSamples": 200, "method": "threshold_shift", "state": "detected", "releaseId": "rel_backend_2_4_0", "evaluationPeriod": "Last 24 hours against the previous 7 days", "evidence": ["P95 moved from 312 ms to 609 ms"], "relatedEventIds": [] }
```

## 8. Nullability summary

- `null` = unknown/unavailable/not applicable. Never use `0` for missing.
- Percentages and rates are `null` when the denominator is zero.
- Percentiles are `null` when sample size is insufficient (`sampleSize < minSamples`).
- Engine-unsupported DB metrics are `{ availability: "unsupported", value: null }`.
- Expiration for licensing is `{ available: false, value: null }`.
- Timestamps for never-observed records (`lastHeartbeatAt`, `lastSuccessAt`, `resolvedAt`, `uploadedAt`) are `null`.

## 9. Caching and cancellation

- Client sends `If-None-Match`; server may answer `304` for unchanged immutable detail reads.
- Responses for list/time-series reads are scoped by all query parameters; `Cache-Control: private, no-store` for live data, `private, max-age=15` for roll-ups is acceptable.
- Clients abort in-flight requests on unmount/filter change (`AbortController`); the mock ignores cancellation (synchronous).

## 10. Live event delivery requirements

- Server push over SSE (`/stream`) with reconnect and `Last-Event-ID`.
- Push messages are thin invalidation notices; clients re-read the affected provider operations.
- The same `snapshot.version` semantics apply: every read after a push must reflect data at least as new as the push.
- No patient data, payloads or secrets in stream frames.
