# Monitoring Requirements Inventory — Dentrooper 360 Monitor

Complete inventory of every metric, event, table, chart and field displayed by the application, with the data contract a production backend must satisfy. IDs are stable (`REQ-<MODULE>-<n>`) and referenced by tests and the audit report.

## Common attributes (apply to every requirement unless overridden)

- **Collection frequency:** 60 s default for gauges/roll-ups; request samples, spans, crash reports, usage events and logs are event-driven (emitted on occurrence, batched ≤ 30 s).
- **Refresh frequency:** UI refreshes on provider push (mock tick 2.5 s; production: SSE push or 30 s poll). Time-series buckets refresh per `rangeKey` (1h→1 min, 6h→5 min, 24h→15 min, 7d→120 min, 30d→360 min).
- **Sampling:** traces may be sampled (trace-level, `sampled` flag); all rates report sample sizes; insufficient samples return `null`/`insufficient_samples`, never a low value.
- **Retention:** mock uses bounded in-memory buffers (`BUFFER_LIMITS`, events 300, audit 200, sync 200, outbox 400, incidents 40). Production: raw events 7 days hot, roll-ups 30 days, traces 7 days, crash reports 30 days, usage aggregates 90 days.
- **Privacy:** operational metadata only — counts, durations, identifiers. No patient data, medical records, credentials, tokens, secrets, raw payloads, or user-entered text. IP addresses only where the auth audit table already stores them.
- **Missing-data behavior:** unknown is `null` (never `0`); stale telemetry (`ageMs > staleAfterMs`) forces health `unknown`; unavailable metrics render an explicit unavailable/unsupported state.
- **Filters:** every list supports `rangeKey` (where time-based), `customerId` (clinic scope), module filters, `search`, `sort`, `page`, `pageSize` unless noted.
- **Provenance:** `source` = verified from Dentrooper 360 today; `derived` = computed from reported fields; `extension` = proposed instrumentation (assumed, not verified).

## Overview (`REQ-OVR`)

| ID | Field | Description | Type/unit | Null | Source | Raw/Derived | Calculation | API op |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| OVR-1 | API availability | Share of window API answered | % | yes | derived | derived | minutes with success ÷ minutes observed | `getOverview` |
| OVR-2 | API error rate | Server error rate | % | yes | derived | derived | 5xx ÷ requests | `getOverview` |
| OVR-3 | Sync success rate | Successful sync runs | % | yes | source | derived | success ÷ executions | `getOverview` |
| OVR-4 | Pending records | Backlog across outboxes | records | yes | source | raw | sum of pending | `getOverview` |
| OVR-5 | Active clinics / healthy / degraded | Clinic health counts | count | no | derived | derived | roll-up by clinic health | `getOverview` |
| OVR-6 | Devices / valid sessions | Registered devices, valid sessions | count | no | derived | derived | count | `getOverview` |
| OVR-7 | Auth failures / security events | Failed logins, security-relevant events | count | no | source | derived | filter audit table | `getOverview` |
| OVR-8 | Open incidents | Incidents currently open | count | no | derived | derived | status = open | `getOverview` |
| OVR-9 | API server errors (24h) | Server errors in window | count | yes | extension | derived | sum of 5xx | `getOverview` |
| OVR-10 | Mobile runtime errors | JS errors in window | count | yes | extension | derived | sum of error groups | `getOverview` |
| OVR-11 | Crash-free sessions | Sessions without crash | % | yes | extension | derived | 1 − crashed ÷ sessions | `getOverview` |
| OVR-12 | API traffic chart | Requests, errors, latency over time | time series | yes | extension | derived | bucket sum/avg/p95 | `getOverview` |
| OVR-13 | Sync chart | Executions, records, failures over time | time series | yes | source | derived | bucket sum | `getOverview` |
| OVR-14 | Security chart | Auth outcomes over time | time series | yes | source | derived | bucket sum | `getOverview` |
| OVR-15 | Service fleet chart | Services by state | distribution | no | source | derived | count by state | `getOverview` |
| OVR-16 | Recent errors / security events / sync failures tables | Latest activity | list | no | mixed | raw/derived | top N desc | `getOverview` |
| OVR-17 | Activity feed (live events) | Latest system events | list | no | mixed | raw | top 120 desc | `getOverview` |
| OVR-18 | Health strip | Per-component health + telemetry age | status list | no | derived | derived | component roll-up | `getOverview` |

## Incidents (`REQ-INC`)

| ID | Field | Description | Type/unit | Null | Source | Raw/Derived | Calculation | API op |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| INC-1 | Incident | Open/resolved incident with title, summary, severity, component, customerId, detectedBy, signal snapshot, startedAt, resolvedAt | record | no | derived | derived | health transition open; healthy → resolved | `getIncidents`, `getIncidentDetail` |
| INC-2 | Open / critical open | Counts of open and critical open incidents | count | no | derived | derived | filter | `getIncidents` |
| INC-3 | Resolved in range | Resolved inside window | count | no | derived | derived | resolvedAt in window | `getIncidents` |
| INC-4 | Mean time to resolve | Average detection→resolution | ms | yes | derived | derived | mean over resolved in range; null if none | `getIncidents` |
| INC-5 | Signal at detection | Threshold signals that opened the incident | object (numeric) | yes | derived | raw | health signals | `getIncidentDetail` |
| INC-6 | Incident timeline | incident.detected / incident.resolved events | event list | no | derived | raw | linked by incidentId | `getIncidentDetail` |

Read-only: no assignment, acknowledgement or resolution workflow.

## Authentication & Security (`REQ-AUTH`)

| ID | Field | Description | Type/unit | Null | Source | Raw/Derived | Calculation | API op |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| AUTH-1 | Audit record | All 14 source fields from audit table | record | per field | source | raw | verbatim | `getAuthAudit` |
| AUTH-2 | Derived classification | category, severity, risk, failureReasonLabel, weight | object | no | derived | derived | registry lookup | `getAuthAudit` |
| AUTH-3 | Login failure rate | Failures ÷ attempts | % | yes | source | derived | ratio | `getAuthAudit` |
| AUTH-4 | Token reuse detections | RefreshReuseDetected count | count | no | source | raw | count | `getAuthAudit` |
| AUTH-5 | Lockouts / unauthorized | Lockout and permission-denied events | count | no | source | raw | count | `getAuthAudit` |
| AUTH-6 | Elevated clinics | Clinics with elevated risk | count | no | derived | derived | riskScore threshold | `getAuthAudit` |
| AUTH-7 | Failure reasons | Distribution by reason | distribution | no | source | derived | count by reason | `getAuthAudit` |
| AUTH-8 | Events by provider | Distribution by providerId | distribution | no | source | derived | count | `getAuthAudit` |
| AUTH-9 | Activity chart | Events, failures over time | time series | yes | source | derived | bucket sum | `getAuthAudit` |
| AUTH-10 | Clinic security table | Per-clinic events, failures, risk | list | no | derived | derived | per clinic | `getAuthAudit` |
| AUTH-11 | Related records | Records sharing session/device/account | list | no | derived | derived | equality match | `getAuthEventDetail` |

## Synchronization (`REQ-SYNC`)

| ID | Field | Description | Type/unit | Null | Source | Raw/Derived | Calculation | API op |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| SYNC-1 | Execution record | Reported + extension fields (see DATA_CONTRACTS §3) | record | per field | source/extension | raw | — | `getSyncMonitor` |
| SYNC-2 | Summary | Executions, succeeded, partial, failed, success rate, records by operation, retries, conflicts | object | yes | source | derived | counts/ratios | `getSyncMonitor` |
| SYNC-3 | Trend chart | Executions and records over time | time series | yes | source | derived | bucket sum | `getSyncMonitor` |
| SYNC-4 | Direction / record charts | Distribution by direction, records by operation | distribution | no | extension | derived | count | `getSyncMonitor` |
| SYNC-5 | Delayed clinics | Clinics whose last success exceeds threshold | list | no | source | derived | freshness check | `getSyncMonitor` |
| SYNC-6 | Running executions | In-flight runs, stuck flag | list | no | source | derived | status = running | `getSyncMonitor` |
| SYNC-7 | Duration percentiles | P50/P95 from execution samples | ms | yes | source | derived | percentile of samples | `getSyncMonitor` |
| SYNC-8 | Related executions/events | Same batch or correlation ID | list | no | derived | raw | correlation match | `getSyncExecutionDetail` |

## Outbox Queues (`REQ-OBX`)

| ID | Field | Description | Type/unit | Null | Source | Raw/Derived | API op |
| --- | --- | --- | --- | --- | --- | --- | --- |
| OBX-1 | Queue rows (remote, core) | Outbox rows per queue | list | no | source | raw | `getOutboxMonitor` |
| OBX-2 | Depth / growth charts | Pending count and growth over time | time series | yes | source | derived | `getOutboxMonitor` |
| OBX-3 | Retries / conflicts | Retry and conflict counts | count | yes | extension | derived | `getOutboxMonitor` |
| OBX-4 | Per-clinic backlog | Pending per clinic | list | no | source | derived | `getOutboxMonitor` |
| OBX-5 | Row detail | One outbox row with error code | record | no | source | raw | `getOutboxMonitor` |

## Windows Services (`REQ-SVC`)

| ID | Field | Description | Type/unit | Null | Source | Raw/Derived | API op |
| --- | --- | --- | --- | --- | --- | --- | --- |
| SVC-1 | Service record | State, heartbeat, version, hostname, license, pending, signals | record | per field | source | raw | `getServicesMonitor` |
| SVC-2 | Fleet state distribution | Services by health state | distribution | no | derived | derived | `getServicesMonitor` |
| SVC-3 | Fleet charts | Heartbeat/backlog trend | time series | yes | source | derived | `getServicesMonitor` |
| SVC-4 | Service detail | One service with history and signals | record | no | source/derived | mixed | `getServiceDetail` |

## Clinics (`REQ-CLN`)

| ID | Field | Description | API op |
| --- | --- | --- | --- |
| CLN-1 | Clinic inventory | Name, code, region, health, devices, pending, last sync | `getClinicsMonitor` |
| CLN-2 | Clinic dashboard | Sync, outbox, services, security, devices, events cards | `getClinicDetail` |
| CLN-3 | Clinic filters/sort/pagination | name, health, region, search | `getClinicsMonitor` |

## Live Events & Logs (`REQ-EVT`, `REQ-LOG`)

| ID | Field | Description | API op |
| --- | --- | --- | --- |
| EVT-1 | Live event feed | Events with severity, component, type, message, correlation, timestamp | `getLiveEvents` |
| EVT-2 | Event filters | severities[], sources[], eventType, minSeverity, customerId, search | `getLiveEvents` |
| EVT-3 | Correlation groups | Events sharing a correlation ID | `getLiveEvents` |
| EVT-4 | Event detail | One event + related events | `getEventDetail` |
| LOG-1 | Structured log table | Sanitized log records (9 sources) with level, message, metadata | `getLogs` |
| LOG-2 | Log filters | level, source, component, customerId, time range, search | `getLogs` |
| LOG-3 | Log detail | Expandable metadata and related-event navigation | `getLogDetail` |

## Backend API (`REQ-API`)

| ID | Field | Description | Type/unit | Null | Source | API op |
| --- | --- | --- | --- | --- | --- | --- |
| API-1 | Availability, health, version, uptime | API overview KPIs | mixed | yes | derived/extension | `getApiMonitor` |
| API-2 | Request totals / RPS / concurrent | Volume KPIs | count, req/s | yes | extension | `getApiMonitor` |
| API-3 | Status class rates | 2xx/3xx/4xx/5xx, client/server error rate, rate limited | % | yes | derived | `getApiMonitor` |
| API-4 | Latency P50/P95/P99 | From raw samples | ms | yes | extension | `getApiMonitor` |
| API-5 | Request/response bytes | Data volume | bytes | yes | extension | `getApiMonitor` |
| API-6 | Unhandled exceptions | Exception count | count | yes | extension | `getApiMonitor` |
| API-7 | Traffic & latency charts | Volume and latency over time | time series | yes | derived | `getApiMonitor` |
| API-8 | Endpoint explorer | Per-endpoint volume, errors, latency, sorted/filtered | list | no | extension | `getApiMonitor` |
| API-9 | Request explorer | Individual request samples with source distinction | list | no | extension | `getApiMonitor` |
| API-10 | Endpoint detail | One endpoint history | record | no | extension | `getEndpointDetail` |
| API-11 | Runtime card | CPU, memory, heap, GC, thread pool | mixed | yes | extension | `getApiMonitor` |
| API-12 | Regressions | API regressions from releases | list | no | derived | `getRegressions` |

## Databases (`REQ-DB`)

| ID | Field | Description | API op |
| --- | --- | --- | --- |
| DB-1 | Instances | Remote SQL Server, Core per clinic, mobile SQLite aggregate | `getDatabaseMonitor` |
| DB-2 | Engine-specific KPIs | Metric support per engine; unsupported/unavailable explicit | `getDatabaseMonitor` |
| DB-3 | Latency / failures / deadlocks / connections / pool / size / long queries | Per-engine metrics | `getDatabaseMonitor` |
| DB-4 | Migrations & backups | Status where reported; availability noted | `getDatabaseMonitor` |
| DB-5 | Database detail | One instance history and metrics | `getDatabaseDetail` |
| DB-6 | Query performance | Query aggregates with P50/P95/P99 from samples, sorted/paginated | `getQueryPerformance` |
| DB-7 | Contention | Blocking/deadlock view | `getDatabaseMonitor` |
| DB-8 | Mobile SQLite aggregate | Aggregated local DB metrics | `getDatabaseMonitor` |

## Mobile Application (`REQ-MOB`)

| ID | Field | Description | API op |
| --- | --- | --- | --- |
| MOB-1 | Stability KPIs | Crash-free sessions, native crashes, JS error rate | `getMobileMonitor` |
| MOB-2 | Error groups | Fingerprinted, deduplicated runtime errors with device/version counts | `getMobileMonitor` |
| MOB-3 | Error group detail | One group with occurrences and affected devices | `getErrorGroupDetail` |
| MOB-4 | Performance | Startup P50/P95 from samples, sample sufficiency | `getMobileMonitor` |
| MOB-5 | Network | Outcomes, timeouts, offline vs failure distinction | `getMobileMonitor` |
| MOB-6 | Advanced performance | Rendering/frame time, resources, feature performance | `getMobilePerformance` |
| MOB-7 | Regressions | Mobile regressions | `getRegressions` |

## Devices & Licensing (`REQ-DEV`, `REQ-LIC`)

| ID | Field | Description | API op |
| --- | --- | --- | --- |
| DEV-1 | Device inventory | Identity, pairing, clinic memberships, session validity, reporting freshness | `getDevicesMonitor` |
| DEV-2 | Device detail | One device: pairing records, sessions, clinics, activity | `getDeviceDetail` |
| DEV-3 | Reporting state | active/idle/silent/never_reported; offline is supported | `getDevicesMonitor` |
| LIC-1 | Eligibility per clinic | eligible/ineligible/unknown, failure reason, evaluations | `getLicensingMonitor` |
| LIC-2 | Licensing charts | Eligibility distribution, failures, activity | `getLicensingMonitor` |
| LIC-3 | License detail | Per-clinic history and expiration note (not reported) | `getLicenseDetail` |

## Traces (`REQ-TRC`)

| ID | Field | Description | API op |
| --- | --- | --- | --- |
| TRC-1 | Trace explorer | traceId, operation, root component, customer, device, start, duration, status, span count, component count, failed spans, error codes | `getTraces` |
| TRC-2 | Trace filters | range, customer, operation, component, duration, status, search | `getTraces` |
| TRC-3 | Trace detail | Spans, waterfall, wall-clock duration, concurrency, self time, coverage, gaps | `getTraceDetail` |
| TRC-4 | Span detail | One span's allowlisted attributes and status | `getTraceDetail` |
| TRC-5 | Dependencies | Component dependency map from spans | `getDependencies` |
| TRC-6 | Trace KPIs | Trace count, error traces, P95 wall-clock duration, failed spans | `getTraces` |

## Crashes (`REQ-CRS`)

| ID | Field | Description | API op |
| --- | --- | --- | --- |
| CRS-1 | Crash groups | Fingerprint, category, count, affected devices/versions, first/last seen | `getCrashes` |
| CRS-2 | Crash KPIs | Crash-free sessions, crash count, affected devices, delayed uploads | `getCrashes` |
| CRS-3 | Crash detail | Sanitized stack frames, symbolication status, breadcrumbs, upload delay | `getCrashDetail` |
| CRS-4 | Crash charts | Crashes over time, by version/category | `getCrashes` |

## Releases & Regressions (`REQ-REL`, `REQ-REG`)

| ID | Field | Description | API op |
| --- | --- | --- | --- |
| REL-1 | Release list | component, version, status, releasedAt, adoption, reporting count, metrics | `getReleases` |
| REL-2 | Release detail | One release with metrics and regressions | `getReleaseDetail` |
| REL-3 | Release comparison | Baseline vs current with denominators and sample sizes | `getReleaseComparison` |
| REL-4 | Release charts | Adoption and stability over time | `getReleases` |
| REG-1 | Regression list | metric, baseline, observed, sampleSize, minSamples, method, state, evidence | `getRegressions` |

## Usage Analytics (`REQ-USG`)

| ID | Field | Description | API op |
| --- | --- | --- | --- |
| USG-1 | Active users | DAU, WAU, MAU (pseudonymous devices) | `getUsage` |
| USG-2 | Sessions & launches | Sessions, launches, offline sessions, average session | `getUsage` |
| USG-3 | Module / screen mix | Sessions by module, visits by screen | `getUsage` |
| USG-4 | Platform / version mix | Devices by platform and app version | `getUsage` |
| USG-5 | Clinic device mix | Devices per clinic | `getUsage` |
| USG-6 | Daily chart | Active users, devices, sessions over days | `getUsage` |
| USG-7 | Definitions | Metric definitions shipped with figures | `getUsage` |

## Telemetry Health (`REQ-TLH`)

| ID | Field | Description | API op |
| --- | --- | --- | --- |
| TLH-1 | Pipeline state | healthy / degraded / unavailable | `getTelemetryHealth` |
| TLH-2 | Source table | Per-source state, last received, expected interval, backlog, coverage, sampling | `getTelemetryHealth` |
| TLH-3 | Issues | Silent/stalled/degraded sources and issues | `getTelemetryHealth` |
| TLH-4 | KPIs & charts | Source counts, coverage, backlog over time | `getTelemetryHealth` |
| TLH-5 | Caveat | Pipeline unavailability does not imply a component is stopped | `getTelemetryHealth` |

## Cross-module investigation (`REQ-INV`)

| ID | Field | Description | API op |
| --- | --- | --- | --- |
| INV-1 | Clinic investigation | Related records across modules for a clinic | `getInvestigation({kind:"clinic"})` |
| INV-2 | Device investigation | Related records for a device | `getInvestigation({kind:"device"})` |
| INV-3 | Request investigation | Related records for an API request | `getInvestigation({kind:"request"})` |

## Settings (`REQ-SET`)

Local only: theme, simulation speed, telemetry freshness threshold, auto-pause when hidden, reset simulation. Not part of the production API.
