# Pre-Integration Audit Report — Dentrooper 360 Monitor

Date: 2026-12-31 · Scope: Phases 0–3 as built in this repository · Mode: read-only audit with targeted fixes (no new features, no redesign).

## 1. Verification results (actual, run in this audit)

| Check | Command | Result |
| --- | --- | --- |
| Automated tests | `npm test` from `frontend/` (`node --test src/lib/monitoring/__tests__/*.test.js`) | **166 tests, 166 pass, 0 fail** (before and after fixes) |
| Linting | `npx eslint . --quiet` | **9 errors before, 0 after** (fixes below) |
| Production build | `npm run build` (`vite build`) | **exit 0**, `dist/client` and `dist/server` emitted |
| Type checking | none configured | **Not available** — the project is JavaScript with JSDoc typedefs; no `typescript` dependency or `tsc` script exists. Not run; outstanding limitation. |

## 2. Findings and dispositions

### 2.1 Confirmed issues corrected

| # | Area | Finding | Fix |
| --- | --- | --- | --- |
| 1 | Lint | 9 `no-empty-pattern` errors from unused `({})` callback parameters in `backend-api.jsx`, `crashes.jsx`, `databases.jsx`, `mobile-application.jsx`, `releases.jsx`, `traces.jsx` | Removed unused parameters; lint clean |
| 2 | Navigation / incomplete module | `/incidents` was still a Phase 0 `ModulePlaceholder` even though it is in the sidebar, the overview "View all" link points to it, and the engine already produced incidents | Implemented the read-only Incidents page using existing incident data: KPIs (open, critical open, resolved in range, mean time to resolve), filters (status, severity, component, clinic, range), sortable/paginated table, detail panel with signal snapshot and timeline |
| 3 | Data correlation | Incident events (`incident.detected` / `incident.resolved`) had no incident identifier, so an incident could not be reliably linked to its events | Added `incidentId` to the two incident event pushes and preserved it in the event record; incident detail timeline and event count use it |
| 4 | Metric/label consistency | Usage page passed `rangeKey: "7d"` while the view hardcoded the label "Last 14 days" and the page meta hardcoded "Last 14 days" | Range key/label now derived from the actual usage window in the view; page meta reads `data.range.label` |
| 5 | Library exports | `index.js` re-exported auth registry names from `auth-events.js`, where they do not exist (they live in `contracts.js`), breaking any import of the monitoring library barrel | Re-exported registry names from `contracts.js` and helpers from `auth-events.js`; `index.js` imports cleanly in Node |

### 2.2 Checked and found consistent (no change)

- **Internal links:** every `to`/`href`/navigation path resolves to a route file (0 unresolved links).
- **Loading / error / empty / stale states:** every data page renders a loading skeleton, an error state with retry, empty states inside charts/tables, and a stale-telemetry indicator where telemetry can age. `live-events` and `settings` read the live snapshot and need no loader.
- **Controls:** no button without a handler; filters, sort, pagination, detail panels and investigation links are wired; simulation controls affect the engine.
- **Metric calculations:** rates and percentiles follow `METRIC_DEFINITIONS.md`; API P50/P95/P99 come from raw samples via `api-metrics.js`; sync percentiles from execution samples; stale telemetry resolves to `unknown`.
- **Duplicate functionality:** one provider, one engine, one snapshot; no second source of truth found; shared list logic in `views/shared.js`.
- **Performance:** list views operate on paginated view models; the mock is synchronous and bounded by `BUFFER_LIMITS`; trace waterfall rendering is bounded by trace span counts.
- **Privacy:** no patient data, credentials, tokens, raw payloads or entered text in any mock fixture or view; usage analytics aggregate/pseudonymous; crash frames and breadcrumbs sanitized; span attributes allowlisted.
- **Offline mobile state:** treated as supported, excluded from failure rates.
- **Licensing:** read-only, expiration explicitly unavailable, no assumed values.
- **Telemetry health:** separate from monitored-system health; pipeline unavailability does not mark components stopped.

### 2.3 Known limitations and non-defects (documented, not changed)

- **Mock simulation constants:** regression baselines, sample sizes and evidence strings in `advanced/releases.js` (and scenario factors in `metrics.js`) are deterministic simulation inputs, not production values. They are intentionally fixed so scenarios reproduce. A production backend must supply real baselines and sample sizes.
- **Detail views read the live snapshot directly** (`buildXDetail(snapshot, …)`) for instant drill-down in the mock. The production provider replaces these with detail endpoints (`PRODUCTION_INTEGRATION_GUIDE.md` §3).
- **Simulation controls and scenario picker** are mock-only and must be gated when a production provider is introduced.
- **No type-check step:** JavaScript project with JSDoc typedefs only.
- **Request cancellation:** the mock provider is synchronous; an HTTP provider must accept `AbortSignal` and `useMonitoringQuery` must forward it.
- **Large traces:** the waterfall is not virtualized; cap spans server-side or virtualize above ~500 spans before production use.
- **Browser-level UI verification:** not performed by automated tests (no browser test runner in the project); the audit verified logic via the 166 unit tests, static link/import checks, lint and production build.

## 3. Data requirements and contracts delivered

- `MONITORING_REQUIREMENTS.md` — requirement inventory with stable IDs per module (overview, incidents, auth, sync, outbox, services, clinics, events, logs, API, databases, mobile, devices, licensing, traces, crashes, releases/regressions, usage, telemetry health, investigation, settings).
- `DATA_CONTRACTS.md` — record shapes, enums, nullability, provenance classes, identifiers.
- `API_SPECIFICATION.md` — 40 provider operations mapped to HTTP endpoints, parameters, schemas, pagination, aggregation, errors, SSE, relationships, examples.
- `METRIC_DEFINITIONS.md` — 38 catalog metrics plus derived formulas, thresholds, percentile, crash and regression rules.
- `DATA_SOURCE_MAPPING.md` — shared raw sources, dependency graph, backend vs presentation calculations.
- `SYSTEM_OVERVIEW.md` — architecture, scope, provenance and privacy model.
- `PRODUCTION_INTEGRATION_GUIDE.md` — provider replacement steps, auth, live events, caching, large data, config, build, privacy.

## 4. Consolidated / superseded documents

- `docs/monitoring/ARCHITECTURE.md` → superseded by `SYSTEM_OVERVIEW.md` (kept as a pointer stub).
- `docs/monitoring/MONITORING_API.md` → superseded by `API_SPECIFICATION.md` + `DATA_CONTRACTS.md` (kept as a pointer stub).
- `docs/history/PHASE2_REPORT.md`, `docs/history/PHASE3_REPORT.md` — kept unchanged as historical implementation reports.

## 5. Readiness conclusion

The frontend is structurally ready for production integration: one replaceable provider seam, documented contracts matching the provider surface, no unresolved navigation or dead controls, and all automated checks passing. Remaining work is backend-side: implement the monitoring API per `API_SPECIFICATION.md`, replace the mock provider per `PRODUCTION_INTEGRATION_GUIDE.md`, and add real collection for the `extension`-provenance metrics. Phase 4 was not started.
