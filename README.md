# Dentrooper 360 — System Monitoring Platform

Internal operations console for the Sol-T Solutions team, giving centralised visibility over the whole Dentrooper 360 ecosystem: the React Native mobile app, the ASP.NET Core backend API, the central SQL Server database, the synchronization engine, the customer-installed Windows synchronization services, both outbox queues and the per-clinic security posture.

**Phase 3 (this deliverable):** advanced observability — distributed tracing with a waterfall, dependency and failure-evidence views, native crash monitoring, advanced mobile performance, advanced database diagnostics, release health with comparison, performance regression detection, usage analytics and telemetry pipeline health. Phases 0, 1 and 2 are preserved, not rebuilt: same design system, same shell, same contracts, same provider seam, same Overview.

See [`docs/PHASE3_REPORT.md`](docs/PHASE3_REPORT.md) for the implementation report: what was completed, the architectural decisions, the limitations and the production instrumentation still required. Phase 2's report remains in [`docs/PHASE2_REPORT.md`](docs/PHASE2_REPORT.md).

> All data on screen is **simulated locally**. No production telemetry is collected, transmitted or stored, and no connection to the Dentrooper 360 backend exists yet.

---

## Stack

| Layer | Choice | Why |
| --- | --- | --- |
| UI runtime | **React 19** | Component model that suits a dense, reusable monitoring surface; concurrent rendering keeps a live dashboard responsive. |
| Application framework | **TanStack Start** (Vite) | File-based routing, typed route params, route-level `head()` metadata and server functions for the later API phase. |
| Language | **JavaScript (ESM) with JSDoc contracts** | The application ships as JS/JSX, so the typed layer is expressed as JSDoc `@typedef`s in `src/lib/monitoring/contracts.js`. Editors and `tsc --checkJs` validate the same information TypeScript would, with no `.ts` toolchain. |
| Styling | **Tailwind CSS + shadcn/ui primitives** | Token-driven theming (light/dark from one set of CSS variables), accessible primitives instead of hand-rolled widgets. |
| Charts | **Recharts** | Declarative SVG charts that re-render cheaply on live data and stay legible in both themes. |
| Server state | **TanStack Query** | Every module read is an async provider call, which is exactly the shape a real monitoring API will have. |
| State | React context + `useSyncExternalStore` | One provider instance, one live snapshot, no global state library. |
| Tests | **`node:test`** (built in) | The data layer is plain JS with no DOM dependency, so it is tested without adding a test framework. |

---

## Getting started

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # production build
npm test         # data-layer tests (node:test)
```

Node 20+ is required (`node:test` and native ESM).

---

## What is implemented

**Application shell** — fixed sidebar navigation grouped into *General*, *Monitoring* and *Administration*, sticky header with environment badge, simulation controls, theme switch, responsive slide-over navigation on small screens.

**Overview** — system health strip, ten KPI cards, seven visualisations, five operational activity surfaces and a live event feed, with time-range and clinic filters and drill-downs into every module.

**Authentication & Security** — the append-only audit table reproduced with its source fields intact (`EventType`, `Succeeded`, `FailureReason`, `ProviderId`, `AccountId`, `CustomerId`, `FromCustomerId`, `ToCustomerId`, `DeviceId`, `SessionId`, `IpAddress`, `MetadataJson`), plus derived severity, risk and failure-reason labels. All 21 supported event types are classified by type and context, so `AccountLocked` is a warning while refresh-token reuse is critical. KPI cards, failure-reason and provider distributions, a filterable/sortable/paginated audit table, per-event detail with related session and device activity, and a per-clinic security summary with risk scoring.

**Synchronization** — five directions (Core push/pull, mobile push/pull, Core acknowledgement) and four statuses, KPI set, success-versus-failure and record-volume trends, per-direction split, execution history with sorting, filtering and pagination, running and stuck batches, delayed clinics, and execution detail with batch siblings and correlated events. Fields already reported by the service are distinguished from extension fields in the documentation.

**Outbox Queues** — the remote mobile and Core database queues modelled separately because their status models differ (Core has no `conflict` or `error` status; a Core failure is a pending record with an error). Combined and per-queue KPIs, backlog growth, status mix, entity and operation splits, per-clinic table, stuck records, and independent filters, sorting and pagination per queue.

**Windows Services** — the full installation inventory with clinics served (one installation can manage several), health transitions driven by heartbeat lag, license state, Core and API connectivity and resource pressure; fleet health and version distributions, license and connectivity filters, and detail with license, resources, heartbeat history, restart history and outages.

**Clinics** — inventory with health roll-up, backlog, sync freshness, license state, device counts and security risk, plus filters, sorting and pagination. Each clinic opens a dashboard that aggregates its services, synchronization, both queues, security posture, devices, events and trends, with every card linking into the matching module already scoped to that clinic.

**Live Events** — a bounded live feed with severity, source, clinic and search filters, severity and component summary, correlation groups that collapse a burst into one incident-shaped story, event detail with related events, and pagination over the retained window.

**Settings** — theme, simulation speed, telemetry freshness threshold, auto-pause when hidden, simulation reset and scenario trigger, data-source disclosure.

**Backend API** — availability, backend health, request volume and rate, success/client/server error rates, average and P50/P95/P99 latency, concurrency, data volume, rate limiting, exceptions, version and uptime; traffic, latency, status-class, method, source and endpoint distributions; a searchable endpoint explorer with per-endpoint history, status mix, sanitized errors and related events; a paginated request explorer that never stores bodies, headers or credentials; and runtime metrics (CPU, memory, heap, GC, thread pool, restarts) labelled as an extension that needs new instrumentation.

**Databases** — one module across three layers with genuinely different capabilities. Remote SQL Server exposes connectivity, query latency, connections, pool, deadlocks, long queries, size, storage, migrations and backup; Core SQL Server is reached through each clinic's Windows service and reports connectivity, latency, failures, outbox backlog and (as extensions) size and schema; mobile SQLite is aggregated across devices with initialization, migrations, size, query duration and pending local changes. An engine capability matrix shows which metrics are reported, derived, an extension, or unsupported, and unsupported is never rendered as zero.

**Mobile application** — registered and reporting devices, platform and version distribution, launches, daily active devices, startup percentiles, runtime error groups with stable fingerprints, affected devices and versions, sanitized stacks, performance distributions (cold/warm start, screen load, navigation, API, local query, sync) with insufficient-sample handling, and client network behaviour kept distinct from backend failures.

**Devices** — a centralized inventory where pairing records, physical devices and clinic memberships are counted separately, with platform, versions, pairing date, last activity, telemetry freshness, synchronization, lock state, sessions and error counts, plus a full device page covering memberships, pairing history, authentication activity, sessions, synchronization, local database, network, runtime errors and events. Strictly read-only.

**Licensing** — monitored clinics, eligible and ineligible counts, unknown status, recent failures, validation activity, failure-reason distribution and last successful validation, with per-clinic history, product identifier, sanitized reason and related synchronization failures. Expiration and billing data are absent and stated as such.

**System logs** — a unified structured explorer across nine sources with severity, source, clinic, device, error code and correlation filters, sorting, pagination, expandable metadata and related-record navigation. Historical querying stays distinct from live events, the security audit and error groups.

**Cross-component investigation** — every detail panel links to related clinics, services, synchronization runs, API requests, database records, devices and logs, following only identifiers that exist on both sides.

**Distributed traces** — one operation followed across the mobile application, backend API, synchronization engine, Windows service and databases. The explorer filters by range, clinic, operation, component, status, duration and version; the detail shows a collapsible waterfall with span offsets, parallel siblings, self time, uninstrumented gaps, allowlisted attributes and related records. Total duration is wall-clock (latest span end minus earliest start) and never the sum of spans. Partially captured traces stay partially captured, and long-running workflows correlate several traces by identifier.

**Dependency and failure evidence** — observed component-to-component communication with volume, P95 latency and error rate per edge, and an unobserved edge shown as unknown rather than zero. Failure evidence is classified as confirmed failure, correlated event, contributing factor or unknown cause; correlation is never phrased as causation and no AI conclusion is produced.

**Crash monitoring** — native crashes on Android and iOS grouped by a stable fingerprint, with crash-free session and user rates, new versus recurring groups, platform and version distribution, and a delayed-upload state because a terminated application reports on its next launch. Crash detail carries a sanitized stack, thread, lifecycle and diagnostic breadcrumbs, device and OS information, memory pressure and related network, synchronization and trace records. Native crashes stay separate from JavaScript errors while sharing one stability picture.

**Advanced mobile performance** — frames per second, frame time, slow and frozen frames, main-thread and JS-thread stalls, freezes, memory and peak memory, CPU, pressure events and terminations, plus feature-level timings for startup, calendar, patients, payments, recalls, authentication, settings and synchronization. Each device is measured against its own refresh rate, rendering is kept apart from network latency, and the calendar instrumentation is labelled as proposed. Battery and energy profiling is declared unsupported rather than estimated.

**Advanced database diagnostics** — a query performance explorer over normalized fingerprints with executions, average, P50/P95/P99, maximum, failures, timeouts, total cost and last seen, sortable by cost, frequency, latency or failure rate; contention for blocking, lock waits, deadlocks, long transactions, pool exhaustion and timeouts; and efficiency for index usage, missing-index candidates, plan changes, growth, storage pressure and resource utilisation. Capability stays per engine: what Core SQL Server cannot expose is shown as unsupported, never as zero.

**Release health** — mobile, backend, Windows service and database schema releases with adoption, reporting count, error rate, synchronization success, crash-free sessions, startup P95 and known regressions, plus a comparison of two versions of the same component that states its sample size and refuses a verdict below the minimum. More traffic is informational, never a regression.

**Regression detection** — read-only, with an explicit rule set: metric, component, baseline, observed, absolute and percentage change, detection timestamp, evaluation window, sample size, affected release, evidence, method and related events. It is a threshold shift with a minimum sample size, not a statistical significance test.

**Usage analytics** — daily, weekly and monthly active users, active devices, launches, sessions, session duration, feature and screen frequency, offline usage, version adoption and platform distribution, with clinic-level aggregates and published definitions. Pseudonymous identifiers only: no keystrokes, recordings, screenshots, entered text, patient search terms, clinical detail or per-employee measurement.

**Telemetry health** — the monitoring platform's own pipeline: incoming events per second, accepted, rejected, dropped and duplicate counts, ingestion error rate, latency, delivery delay, backlog, per-source last event, coverage, sampling, storage and unsupported schema versions, with event, received and processing timestamps, clock skew, delayed delivery, out-of-order events and partial ingestion. A pipeline outage never marks a monitored component as stopped.

**Still a placeholder (Phase 4):** Incidents. It states its scope so navigation is final.

**Simulation** — deterministic metric series, service heartbeats and outages, both queues, audit records, sync executions with batches and retries, correlation-aware events, automatic incident detection and **fifteen** scenarios that move every module at once: API outage, Core database disconnection, Windows service outage, growing backlog, stuck batch, partial and repeated sync failure, delayed clinic sync, elevated authentication failures, token reuse, account lockout, license failure, multiple simultaneous clinic issues, stale telemetry and normal operation.

---

## Project structure

```
src/
  lib/
    monitoring/                 # the whole data layer — no React, no DOM
      contracts.js              # enums, registries, provenance + JSDoc typedefs
      random.js                 # deterministic hashing / noise / seeded RNG
      catalog.js                # synthetic clinics, services, devices, accounts
      metrics.js                # metric definitions + bucketed series generator
      health.js                 # component, service and clinic classification
      auth-events.js            # audit event semantics, classification, risk
      engine.js                 # simulation engine (buffers, ticks, incidents, scenarios)
      view.js                   # snapshot -> Overview view model
      views/                    # snapshot -> module view models
        shared.js               # filtering, sorting, pagination, telemetry block
        auth.js  sync.js  outbox.js  services.js  clinics.js  events.js
      provider.js               # provider contract + mock implementation
      lookup.js                 # small id -> label helpers
      __tests__/                # 12 node:test suites
    chart-theme.js              # chart palette and axis tokens
    format.js                   # locale/time-zone-stable formatting
    theme.jsx                   # light / dark / system theme provider
    settings.jsx                # persisted application settings
    navigation.js               # navigation model
  context/
    MonitoringProvider.jsx      # the single provider instance + live snapshot
  components/
    layout/                     # shell, sidebar, header, page header, simulation controls
    monitoring/                 # reusable design-system components
    overview/                   # Overview sections
    security/  sync/  outbox/  services/  clinics/  events/   # module composition
    settings/                   # settings primitives
  hooks/
    useOverview.js              # provider -> Overview data
    useMonitoringQuery.js       # provider read -> TanStack Query
  routes/
    _app.jsx                    # pathless shell layout (providers + chrome)
    _app/index.jsx              # Overview
    _app/monitoring/auth-security.jsx
    _app/monitoring/synchronization.jsx
    _app/monitoring/outbox-queues.jsx
    _app/monitoring/windows-services.jsx
    _app/monitoring/live-events.jsx
    _app/clinics.index.jsx      # clinic inventory
    _app/clinics.$customerId.jsx# clinic dashboard
    _app/settings.jsx           # Settings
    _app/…                      # all Phase 0–3 modules
docs/SYSTEM_OVERVIEW.md           # architecture, scope, provenance, privacy
docs/MONITORING_REQUIREMENTS.md   # inventory of every metric, event, table and field
docs/DATA_CONTRACTS.md            # record shapes, enums, identifiers, nullability
docs/API_SPECIFICATION.md          # backend API contract (40 provider operations)
docs/METRIC_DEFINITIONS.md        # metric catalog, formulas, thresholds, regression rules
docs/DATA_SOURCE_MAPPING.md       # shared raw sources, backend vs presentation calculations
docs/PRODUCTION_INTEGRATION_GUIDE.md # replacing the mock provider with real APIs
docs/AUDIT_REPORT.md              # pre-integration audit findings, fixes, verification
```

---

## Documentation

- [`docs/SYSTEM_OVERVIEW.md`](docs/SYSTEM_OVERVIEW.md) — architecture, scope, modules, provenance classes and privacy model.
- [`docs/MONITORING_REQUIREMENTS.md`](docs/MONITORING_REQUIREMENTS.md) — complete inventory of every metric, event, table, chart and data field.
- [`docs/DATA_CONTRACTS.md`](docs/DATA_CONTRACTS.md) — record shapes, enums, identifiers, nullability and provenance.
- [`docs/API_SPECIFICATION.md`](docs/API_SPECIFICATION.md) — backend API contract: endpoints, parameters, schemas, pagination, aggregation, errors, SSE, examples.
- [`docs/METRIC_DEFINITIONS.md`](docs/METRIC_DEFINITIONS.md) — 38 catalog metrics plus derived formulas, health thresholds, percentile, crash and regression rules.
- [`docs/DATA_SOURCE_MAPPING.md`](docs/DATA_SOURCE_MAPPING.md) — shared raw sources, dependency graph, backend vs presentation calculations.
- [`docs/PRODUCTION_INTEGRATION_GUIDE.md`](docs/PRODUCTION_INTEGRATION_GUIDE.md) — provider abstraction, replacement steps, authentication, live events, caching, large data, build, privacy.
- [`docs/AUDIT_REPORT.md`](docs/AUDIT_REPORT.md) — pre-integration audit findings, fixes and verification results.
- [`docs/PHASE2_REPORT.md`](docs/PHASE2_REPORT.md), [`docs/PHASE3_REPORT.md`](docs/PHASE3_REPORT.md) — historical implementation reports.

---

## Health and severity

Health states: **Healthy · Degraded · Unhealthy · Unreachable · Unknown**.
Severity levels: **Debug · Information · Warning · Error · Critical**.

The two are independent: a component can be healthy while emitting errors, and an incident carries its own severity. Missing or outdated telemetry is **never** interpreted as healthy — a stale healthy component is reported as `Unknown`, and the roll-up treats `Unknown` as worse than `Healthy`.

## Privacy

Monitoring records are restricted by contract to operational metadata. They never contain patient information, medical records, photographs, financial transactions, passwords, tokens, API keys, database credentials, raw request/response bodies or raw synchronization payloads. Users are represented by synthetic identifiers (`usr_4c81`), clinics by fictional tenants, and event metadata holds route templates, status codes, record counts and regions only. Errors are structured and sanitised; no payload is ever stored or rendered.

---

## Phase roadmap

| Phase | Scope |
| --- | --- |
| **0 (done)** | Foundation, design system, shell, contracts, mock engine, Overview |
| **1 (done)** | Authentication & Security, Synchronization, Outbox Queues, Windows Services, Clinics, Live Events |
| **2 (done)** | Backend API, Databases, Mobile Application, Devices, Licensing, System Logs, cross-component investigation |
| **3 (now)** | Distributed traces, dependencies and evidence, crash monitoring, advanced mobile performance, database diagnostics, release health, regressions, usage analytics, telemetry health |
| 4 | Incidents, real telemetry ingestion and instrumentation, alert rules, notification delivery, exports |

Phase 4 does not start until Phase 3 is reviewed and approved.
