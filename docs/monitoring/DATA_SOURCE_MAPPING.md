# Data Source Mapping — Dentrooper 360 Monitor

Which displayed numbers share the same underlying measurements, which calculations belong on the backend, and which are presentation-only.

## 1. Shared raw sources

| Raw source (one collection pipeline) | Provenance | Metrics/views derived from it |
| --- | --- | --- |
| Authentication audit table (append-only, verified schema) | source | Auth events, failure reasons, login failure rate, token reuse, lockouts, clinic security risk, overview security KPIs, security audit log filter |
| Windows service heartbeat & sync runs | source | Service state/heartbeat, sync executions, sync success rate, backlog, delayed clinics, license eligibility, service health, overview sync KPIs |
| Outbox tables (remote & Core) | source | Outbox depth, growth, retries, conflicts, per-clinic backlog, sync failure correlation |
| License evaluations (from sync service) | source | Eligibility, failures, failure reasons, licensing charts/KPIs |
| Backend API request samples (middleware, extension) | extension | API availability, volume, RPS, status classes, rate limits, latency P50/P95/P99, concurrent, bytes, runtime, endpoint/request explorers, API regressions |
| Unhandled exception events (extension) | extension | API exceptions, error groups, recent errors, log records |
| Database samples (remote SQL Server, Core, SQLite) | source/extension | Database KPIs, latency, failures, deadlocks, connections, pool, size, long queries, contention, query performance |
| Mobile error events (extension) | extension | Runtime error groups, mobile error table, JS error rate, crash-free comparison |
| Mobile performance & network samples (extension) | extension | Startup P50/P95, frame time, memory, rendering/resource/feature metrics, network outcomes |
| Native crash reports (extension) | extension | Crash groups, crash-free sessions, native crash rate, symbolication states, crash regressions |
| Distributed spans (extension) | extension | Traces, waterfalls, dependencies, trace P95, span failures, trace-related regressions |
| Usage events (pseudonymous, extension) | extension | DAU/WAU, sessions, launches, offline sessions, module/screen/platform/version mix, clinic device mix |
| Collector heartbeats & backlog (extension) | extension | Telemetry source health, pipeline state, coverage, sampling |
| Device registry + telemetry presence | derived | Device inventory, reporting state, pairing semantics, clinic memberships |
| Incidents (derived from component health transitions) | derived | Incidents page, overview active incidents, incident.detected/resolved events |

No metric requires its own collection pipeline. Where a metric appears in several modules it must be computed once from the same raw source and reused.

## 2. Dependency graph

```
auth audit ──┬─> Auth module ─> overview security KPIs ─> clinic security risk
             └─> system logs (source filter)

sync runs ───┬─> Sync module ─> delayed clinics ─> clinic detail
             ├─> service health (with heartbeats)
             ├─> license eligibility ─> Licensing module
             └─> sync regressions

outbox rows ─┬─> Outbox module ─> clinic outbox card
             └─> backlog signal ─> service/overview health

API request samples ─┬─> API module KPIs/charts/explorers
                     ├─> error groups ─> logs
                     ├─> API runtime (process metrics)
                     └─> API latency/error regressions

spans ───────┬─> Traces module, waterfall, dependencies
             ├─> trace-linked events/logs
             └─> sync duration P95 (correlated)

crash reports ─┬─> Crashes module
               ├─> crash-free sessions
               ├─> usage version mix (adoption)
               └─> crash regressions

usage events ────> Usage module ─> overview crash-free/active KPIs

collector heartbeats ──> Telemetry Health (never feeds monitored health)

component health ──> Incidents ─> incident events ─> live events / logs
```

## 3. Backend vs presentation calculations

### Must be calculated on the backend (returned ready-to-render)

- All time-series buckets and their aggregation (sum/avg/percentiles) for the requested `rangeKey`.
- Percentiles (P50/P95/P99) from raw samples or histograms.
- Rates and ratios (success rate, error rates, crash-free %, adoption %).
- Health classification, thresholds, staleness resolution (`unknown` when stale), incident detection and resolution.
- Error/crash grouping and fingerprints, regression evaluation (`evaluateRegression` rules).
- Trace wall-clock duration, self time, concurrency, coverage, gaps.
- Pagination, filtering, sorting (per module parameters in `API_SPECIFICATION.md`).
- Counts and facets for filter dropdowns.
- Telemetry block (`lastTelemetryAt`, `ageMs`, `stale`).
- Cross-module relationships (`getInvestigation`, related records).

### Presentation-only (may stay in the frontend)

- Formatting: numbers, percentages, durations, clock/date formatting, locale/time zone display.
- Labels from enums shipped in contracts.
- Choosing chart series colours and layout.
- Client-side page state (selected row, open detail panel, filter inputs before dispatch).
- Sort indicator and empty-state copy.

### Rule

The frontend view models in `frontend/src/lib/monitoring/views/*.js` currently perform both sets of calculations because the provider is a mock. In production, the backend performs the "backend" list and the HTTP provider returns the same view-model shapes unchanged, so components require no changes.

## 4. Consistency guarantees

- One snapshot, many views: the mock builds every view from one `MonitoringSnapshot`; the API must satisfy the same guarantee by deriving all responses from the same source data at the same evaluation instant.
- Scenario/failure propagation (mock): a triggered scenario affects services, clinics, queues, sync, API, databases, devices, licensing, mobile, events, logs, traces, crashes and telemetry consistently.
- Metrics that appear in more than one place (overview KPIs vs module KPIs) must be equal for the same range and scope; the regression tests assert this.
