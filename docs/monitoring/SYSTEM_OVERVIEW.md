# System Overview — Dentrooper 360 Monitor

Status: Phases 0–3 complete, pre-integration audit passed (see `AUDIT_REPORT.md`).
All displayed data is produced by the local simulation engine. No production telemetry is collected.

## 1. Purpose

`Dentrooper 360 Monitor` is a standalone internal web application for the Sol-T Solutions development team. It provides operational visibility across the Dentrooper 360 ecosystem:

- React Native mobile application (iOS and Android)
- ASP.NET Core backend API
- Centralized SQL Server database
- Synchronization engine
- Windows synchronization services installed in customer infrastructure
- Customer-side Core SQL Server databases
- Local mobile SQLite databases

The application is maintained independently from the Dentrooper 360 repository and is designed so a production telemetry API can replace the simulation without UI changes.

## 2. Scope

Implemented (Phases 0–3):

| Phase | Capability |
| --- | --- |
| 0 | Foundation, design system, navigation, simulation engine, provider abstraction, overview dashboard |
| 1 | Authentication & security, synchronization, outbox queues, Windows services, clinics, live events |
| 2 | Backend API, databases, mobile application, devices, licensing, system logs, cross-component investigation |
| 3 | Distributed traces, crash monitoring, releases & regressions, usage analytics, telemetry pipeline health, advanced mobile/database performance |

Explicitly out of scope (not implemented, not planned here): Phase 4 features, production telemetry collection, production APIs, database infrastructure, administrative operations (device unlock, unpair, session revocation, licensing administration), alert configuration, exports, dashboard customization.

## 3. Architecture

```
frontend/src/routes/_app/**           screens (file-based routes, TanStack Router)
   │  reads view models through hooks only
   ▼
frontend/src/context/MonitoringProvider.jsx    one provider instance, one live snapshot
   │
   ▼
frontend/src/hooks/useMonitoringQuery.js  provider read → TanStack Query cache
frontend/src/hooks/useOverview.js
   │
   ▼
frontend/src/lib/monitoring/provider.js   the only replaceable seam (mock ↔ HTTP)
   │
   ├── engine.js                       stateful simulation (clock, buffers, incidents, scenarios)
   │      ├── catalog.js               synthetic estate (clinics, services, devices, accounts)
   │      ├── metrics.js               deterministic metric series
   │      ├── observability.js         Phase 2 synthetic state (API, DB, mobile, devices, logs)
   │      ├── advanced/*.js            Phase 3 synthetic state (traces, crashes, releases, usage, telemetry)
   │      ├── auth-events.js           audit event semantics and classification
   │      └── health.js                classification and roll-up
   │
   └── views/*.js                      snapshot ➜ presentation view models
          shared.js                    filtering, sorting, pagination, telemetry block
          incidents.js, auth.js, sync.js, outbox.js, services.js, clinics.js, events.js,
          api.js, databases.js, mobile.js, devices.js, licensing.js, logs.js, investigation.js,
          traces.js, crashes.js, releases.js, usage.js, telemetry.js, queries.js, performance.js
```

Rules:

1. Presentation never computes domain numbers. KPIs, charts and tables in one view read the same view model.
2. `frontend/src/lib/monitoring/*` has no React and no DOM; it is testable in plain Node (`node:test`).
3. Only `provider.js` knows how data is produced. Components never import the engine.
4. Mock data is never hardcoded in components. The estate lives in `catalog.js`; event templates, scenarios and failure behaviour live in the engine.
5. One snapshot, many views: an outage appears consistently in services, clinics, queues, sync, security, API, traces, crashes, logs and the live feed.
6. Missing or stale telemetry is never classified as healthy. Health state and event severity are independent.
7. Percentiles are computed from samples or compatible series, never by averaging percentiles.
8. Offline mobile operation is a supported state, not an unhealthy one.
9. Telemetry pipeline health is monitored separately from the health of the monitored estate.

## 4. Modules and routes

| Module | Route | View model | Provider read |
| --- | --- | --- | --- |
| Overview | `/` | `view.js` | `getOverview` |
| Incidents | `/incidents` | `views/incidents.js` | `getIncidents`, `getIncidentDetail` |
| Clinics | `/clinics`, `/clinics/$customerId` | `views/clinics.js` | `getClinicsMonitor`, `getClinicDetail` |
| Devices | `/devices`, `/devices/$deviceId` | `views/devices.js` | `getDevicesMonitor`, `getDeviceDetail` |
| Licensing | `/licensing` | `views/licensing.js` | `getLicensingMonitor`, `getLicenseDetail` |
| Authentication & Security | `/monitoring/auth-security` | `views/auth.js` | `getAuthAudit`, `getAuthEventDetail` |
| Synchronization | `/monitoring/synchronization` | `views/sync.js` | `getSyncMonitor`, `getSyncExecutionDetail` |
| Outbox Queues | `/monitoring/outbox-queues` | `views/outbox.js` | `getOutboxMonitor` |
| Windows Services | `/monitoring/windows-services` | `views/services.js` | `getServicesMonitor`, `getServiceDetail` |
| Backend API | `/monitoring/backend-api` | `views/api.js` | `getApiMonitor`, `getEndpointDetail` |
| Databases | `/monitoring/databases` | `views/databases.js`, `views/queries.js` | `getDatabaseMonitor`, `getDatabaseDetail`, `getQueryPerformance` |
| Mobile Application | `/monitoring/mobile-application` | `views/mobile.js`, `views/performance.js` | `getMobileMonitor`, `getErrorGroupDetail`, `getMobilePerformance` |
| System Logs | `/monitoring/system-logs` | `views/logs.js` | `getLogs`, `getLogDetail` |
| Live Events | `/monitoring/live-events` | `views/events.js` | `getLiveEvents`, `getEventDetail` |
| Traces | `/monitoring/traces` | `views/traces.js` | `getTraces`, `getTraceDetail`, `getDependencies` |
| Crash Monitoring | `/monitoring/crashes` | `views/crashes.js` | `getCrashes`, `getCrashDetail` |
| Releases | `/monitoring/releases` | `views/releases.js` | `getReleases`, `getReleaseDetail`, `getReleaseComparison`, `getRegressions` |
| Usage Analytics | `/monitoring/usage` | `views/usage.js` | `getUsage` |
| Telemetry Health | `/monitoring/telemetry-health` | `views/telemetry.js` | `getTelemetryHealth` |
| Settings | `/settings` | — | local settings + simulation controls |

Cross-module investigation: `getInvestigation({ kind, id })` returns related records across modules for a clinic, device or API request.

## 5. Provenance classes

Every field is classified so the API layer can label what is verified from Dentrooper 360 versus proposed instrumentation:

| Class | Meaning |
| --- | --- |
| `source` | Already reported by a Dentrooper 360 system today (e.g. authentication audit table, Windows service sync runs, license eligibility). |
| `derived` | Computed from reported fields (rates, percentiles, roll-ups, health). |
| `extension` | Requires new production instrumentation before it can be real (API middleware, crash capture, tracing, usage events). |

The authoritative per-field lists are exported from `contracts.js` (`AUTH_*`, `SYNC_RUN_SOURCE_FIELDS`, `SYNC_RUN_EXTENSION_FIELDS`, `SERVICE_SIGNAL_SOURCE`, `DB_METRIC_SUPPORT`, `SPAN_ATTRIBUTE_ALLOWLIST`, etc.) and summarised in `DATA_CONTRACTS.md`.

## 6. Privacy model

- No patient information, medical records, credentials, tokens, secrets, or raw request/response/sync payloads are modelled or displayed.
- Clinics, devices and accounts are fictional with synthetic identifiers (`cust_*`, `dev_*`, `svc_*`, `acct_*`).
- Usage analytics is aggregate and pseudonymous: no keystrokes, screenshots, entered text or patient search terms.
- Logs and crash reports are sanitized; stack frames and breadcrumbs are modelled on an allowlist.
- IP addresses appear only where the source audit table already stores them (authentication audit).

## 7. Documentation set

| Document | Purpose |
| --- | --- |
| `SYSTEM_OVERVIEW.md` | This document |
| `MONITORING_REQUIREMENTS.md` | Inventory of every metric, event, table, chart and field |
| `DATA_CONTRACTS.md` | Record shapes, enums, identifiers, nullability, provenance |
| `API_SPECIFICATION.md` | Backend API contract for a separate backend implementer |
| `METRIC_DEFINITIONS.md` | Metric catalog, formulas, thresholds, regression rules |
| `DATA_SOURCE_MAPPING.md` | Shared underlying data, dependency graph, backend vs presentation calculations |
| `PRODUCTION_INTEGRATION_GUIDE.md` | Replacing the mock provider with real APIs |
| `AUDIT_REPORT.md` | Pre-integration audit findings, fixes and verification results |
| `PHASE2_REPORT.md`, `PHASE3_REPORT.md` | Historical implementation reports (unchanged) |
