# Phase 2 — Implementation report

## 1. Scope delivered

| Deliverable | Status | Where |
| --- | --- | --- |
| Backend API monitoring | Complete | `/monitoring/backend-api` |
| Database monitoring | Complete | `/monitoring/databases` |
| Mobile application monitoring | Complete | `/monitoring/mobile-application` |
| Device monitoring | Complete | `/devices`, `/devices/:deviceId` |
| Licensing monitoring | Complete | `/licensing` |
| Centralized system logs | Complete | `/monitoring/system-logs` |
| Cross-component investigation | Complete | Shared `InvestigationLinks` in every detail panel |
| Updated overview | Complete | Four observability KPIs added to `/` from the same snapshot |
| Extended simulation engine | Complete | `observability.js`, 23 new scenarios |
| Updated contracts | Complete | `contracts.js`, `metric-catalog.js` |
| Updated integration reference | Complete | `docs/MONITORING_API.md` §16–21 |
| Automated tests | Complete | 131 tests, 36 new |
| Updated architecture documentation | Complete | `docs/ARCHITECTURE.md` §15–19 |

## 2. Architectural decisions

1. **One observability state module.** API requests, backend runtime, database instances, mobile telemetry, device telemetry, licensing evaluations and logs are generated in `observability.js` and spread into the existing snapshot. No module owns a second dataset, so a scenario cannot make two dashboards disagree.
2. **Provenance is part of the contract.** Every signal is `source`, `derived` or `extension`, and the UI says which. Runtime metrics, restart history, per-entity sync results and Core database sizes are labelled as extensions rather than presented as production data.
3. **Engine capability is data, not prose.** `DB_METRIC_SUPPORT` is a matrix; `unsupported` is a legitimate answer that reaches the screen as "unsupported" instead of `0`.
4. **Percentiles from samples only.** Global latency percentiles come from the metric layer (raw-sample based); endpoint percentiles are each endpoint's own profile. Neither is computed by averaging the other.
5. **Rates carry denominators.** `ratePercent` returns `null` on a zero denominator, and the UI renders "no samples" instead of `0%`.
6. **HTTP classes are five, not two.** 401, 403 and 429 are classified separately from client errors; only 5xx counts as a backend failure.
7. **Error grouping by fingerprint.** `category + normalized message` hashed; identifiers and numbers are normalized away so one defect stays one group.
8. **Devices are three concepts.** Pairing record, physical device and clinic membership are counted and displayed separately, and `DevicePairing` credential columns are excluded from the contract.
9. **Logs are historical, events are live.** Log entries reference the same underlying events by correlation identifier rather than duplicating a second narrative.
10. **Read-only everywhere.** No unlocking, unpairing, session revocation, license activation or administrative action exists in this phase.

## 3. Simulation scenarios (23 new, 38 total)

API: `api_volume_spike`, `api_latency_spike`, `http_500_spike`, `http_429_spike`, `backend_outage`, `backend_process_restart`, `backend_memory_pressure`, `thread_pool_saturation`.
Databases: `remote_db_connectivity_failure`, `db_slow_queries`, `db_transaction_failures`, `db_deadlocks`, `core_db_connectivity_failure`.
Mobile and devices: `mobile_network_timeouts`, `mobile_js_errors`, `mobile_migration_failure`, `mobile_slow_startup`, `mobile_version_errors`, `mobile_outdated_versions`, `device_lockout`.
Licensing and telemetry: `licensing_validation_failure`, `missing_telemetry`, `concurrent_component_failures`.

Each affects metric series **and** engine state, so the consequence is visible everywhere: a Core database disconnection makes the Core instances unreachable, marks service Core connectivity down, stalls synchronization freshness, grows the Core outbox and emits database and service events.

## 4. Production instrumentation still required

| Requirement | Owner | Why it matters |
| --- | --- | --- |
| ASP.NET Core middleware request instrumentation | Backend | Source of `ApiRequest`; the existing centralized pipeline is the integration point |
| Process runtime metrics (CPU, memory, heap, GC, thread pool, restarts) | Backend host | Currently a simulated extension |
| Centralized SQL Server diagnostics (connections, pool, deadlocks, long queries, storage, backup) | Database operations | Remote engine only today |
| Core database size, schema version, migration and transaction failures | Windows service | Requires permissions the service does not currently hold; modelled as extension or unsupported |
| Mobile telemetry SDK (errors, performance, network, local database) | Mobile application | Existing Axios logging is development-oriented and must not be forwarded |
| Device operating-system version, model and telemetry timestamps | Mobile application | Needed for version/model breakdowns |
| Structured, sanitized Windows service logging | Windows service | Current rolling file logger is not a safe central source |
| Retention and ingestion endpoints | Platform | Phase 3 |

## 5. Known limitations

- All telemetry is simulated; nothing is ingested.
- The request and log buffers are bounded windows (600 requests, 900 logs), not searchable history.
- Native crash capture, frame-rate and battery profiling, and distributed tracing are excluded by scope.
- Licensing has no expiration, renewal or billing data, and the UI states this rather than guessing.
- Cross-component navigation follows only identifiers that exist on both sides; where correlation data is missing the link is absent.
- Incidents remain threshold-based; there is no assignment or workflow.

## 6. Verification

```
npm test     → 131 tests, 131 pass
```

Coverage includes API metric calculations, percentile correctness, HTTP classification, per-engine metric availability, mobile activity definitions, device identity and memberships, licensing transitions, error grouping and deduplication, log filtering/sorting/pagination, cross-component relationships, scenario consistency, missing and stale telemetry, privacy restrictions, and full Phase 0/1 regression.

Phase 3 does not start until this phase is reviewed and approved.
