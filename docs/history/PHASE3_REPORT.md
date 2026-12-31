# Phase 3 — Implementation report

## 1. Scope delivered

| Deliverable | Status | Where |
| --- | --- | --- |
| Distributed tracing | Complete | `/monitoring/traces` |
| Dependency and investigation views | Complete | Traces page, shared evidence panels |
| Native crash monitoring | Complete | `/monitoring/crashes` |
| Advanced mobile performance | Complete | `/monitoring/mobile-application` |
| Advanced database diagnostics | Complete | `/monitoring/databases` |
| Release health | Complete | `/monitoring/releases` |
| Performance regression detection | Complete | Releases page, API and database modules |
| Application usage analytics | Complete | `/monitoring/usage` |
| Telemetry pipeline health | Complete | `/monitoring/telemetry-health` |
| Updated overview dashboard | Complete | Three Phase 3 KPIs on `/` |
| Extended simulation engine | Complete | `advanced/`, 25 new scenarios (63 total) |
| Updated typed contracts | Complete | 16 new contracts in `contracts.js` |
| Updated integration reference | Complete | `docs/MONITORING_API.md` §22–30 |
| Automated tests | Complete | 166 tests, 35 new |
| Updated architecture documentation | Complete | `docs/ARCHITECTURE.md` §16–17 |

## 2. Architectural decisions

1. **One advanced state module.** Traces, crashes, rendering, resources, feature timings, query aggregates, contention, releases, regressions, usage and pipeline health are generated in `advanced/` and spread into the existing snapshot. No module owns a second dataset.
2. **Wall-clock duration is enforced in code.** `traceWindow` returns `max(end) − min(start)`; the sum of spans is a separate, labelled figure. Parallel spans are real overlaps, proven by `maxConcurrency`.
3. **Missing data stays missing.** Incomplete traces drop spans, orphan children are flagged rather than re-parented, and cycles degrade safely instead of hanging the waterfall.
4. **Crashes are a separate contract from JavaScript errors.** They carry a stack, thread, symbolication and upload delay. `occurredAt` and `reportedAt` are distinct, so "awaiting upload" is modelled instead of assumed.
5. **Native and JavaScript stability share one picture without merging.** The trend chart plots both and a combined line, while the contracts stay separate.
6. **Rates carry denominators.** Release metrics, crash-free rates and comparison rows are normalised; traffic is informational and never a regression.
7. **Regression detection is explicit.** `evaluateRegression` applies a threshold shift with a hard minimum sample size and returns `insufficient_samples` with no percentage below it. The UI states the method.
8. **Correlation is labelled as correlation.** Failure evidence is classified as confirmed failure, correlated event, contributing factor or unknown cause, and no AI conclusion is produced.
9. **Pipeline health is a separate state machine.** An ingestion outage sets `componentsMarkedStopped: false` and explains why a silent component cannot be called stopped.
10. **Refresh rate drives the frame budget.** Rendering samples carry the panel refresh rate, so 60 Hz and 120 Hz devices are never compared against one threshold.
11. **Database capability stays per engine.** Index usage and plan changes are extensions or unsupported on Core databases; unsupported is shown as unsupported, never as zero.
12. **Usage is aggregate and pseudonymous.** Definitions ship with the figures, and the exclusion list is part of the contract.

## 3. Simulation scenarios (25 new, 63 total)

Tracing: `slow_distributed_request`, `failed_database_span`, `incomplete_distributed_trace`, `parallel_span_execution`.
Crash: `native_android_crash`, `native_ios_crash`, `delayed_crash_report`, `unsymbolicated_crash`, `release_crash_increase`.
Performance: `memory_pressure`, `calendar_scroll_regression`, `startup_regression`.
Database: `database_blocking`, `connection_pool_exhaustion`, `query_performance_regression`.
Release: `api_latency_after_deployment`, `service_version_sync_failure`, `adoption_increase`.
Telemetry: `telemetry_backlog`, `duplicate_telemetry`, `delayed_telemetry`, `telemetry_outage`, `out_of_order_events`, `insufficient_samples`.
Incident: `phase3_concurrent_failures`.

Each scenario changes advanced state **and**, where it belongs to a release, the release objects themselves, so the release list, the comparison and the regression verdict always agree.

## 4. Production instrumentation still required

| Requirement | Owner | Why it matters |
| --- | --- | --- |
| Span emission in the backend middleware, Windows service and mobile client | Backend, service, mobile | Source of `DistributedTrace` and `TraceSpan`; the centralized pipeline is the natural integration point |
| Trace context propagation across HTTPS and TDS calls | Backend, service | Without propagation, a trace stops at the first hop |
| Native crash handler and launch-time upload queue | Mobile | Source of `CrashReport`; iOS jetsam/watchdog only when the system surfaces it |
| Symbol upload pipeline | Build/release | Symbolication status and readable frames |
| Frame, stall and freeze metrics | Mobile | Rendering performance; JS-thread stalls are not universally observable |
| Process memory and CPU reporting | Mobile | `ResourceUsageSample`; battery and energy remain unsupported |
| Screen-level and calendar timers | Mobile | Feature performance, including the proposed calendar measurements |
| Server-side query statistics | Database operations | `QueryPerformanceAggregate`; Core needs permissions the service does not hold |
| Server diagnostics for blocking, deadlocks, pool and plans | Database operations | Contention and efficiency on Core databases |
| Release metadata (build, release timestamp) and per-release counters | All components | Adoption, error rate and crash-free per release |
| Ingestion endpoint with dedup, ordering and clock-skew handling | Platform | `TelemetryIngestionMetrics` and `TelemetrySourceHealth` |

## 5. Known limitations

- All advanced telemetry is simulated; no SDK, collector or ingestion endpoint is integrated.
- Trace and crash buffers are bounded windows (220 traces, 400 crash reports), not searchable history.
- Symbolication is modelled, not performed.
- Distributed tracing export, native profiling, battery/energy profiling and frame-accurate rendering are out of scope.
- Regression detection is a threshold shift, not a statistical significance test.
- No alert rules, notifications, incident workflow, export or dashboard customisation.
- Cross-module links follow identifiers that exist on both sides; where correlation data is missing the link is absent rather than guessed.

## 6. Verification

```
npm test     → 166 tests, 166 pass
```

Coverage includes trace hierarchy and orphan handling, cycle safety, wall-clock versus summed duration, parallel spans, incomplete traces, failed database spans, attribute allowlists, crash grouping and deduplication, crash-free arithmetic, percentile rank, refresh-rate budgets, per-engine query availability, release comparison accuracy, regression thresholds and the sample gate, usage definitions and monotonicity, pipeline outage semantics, duplicate/delayed/out-of-order delivery, buffer bounds, explorer filtering and sorting, dependency edges, evidence classification, every Phase 3 view model, all 25 scenarios, and full Phase 0/1/2 regression.

Phase 4 does not start until this phase is reviewed and approved.
