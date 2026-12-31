# Metric Definitions — Dentrooper 360 Monitor

Single source of truth: `frontend/src/lib/monitoring/metric-catalog.js` (`METRIC_DEFINITIONS`, 38 entries) plus the derived definitions below. Each entry is the contract a collector must satisfy; views must compute exactly these formulas.

Provenance column: **source** = already reported by Dentrooper 360 today; **derived** = computed from reported fields; **extension** = requires new production instrumentation. Nothing is presented as verified production data until the collector exists.

## 1. API metrics

| Key | Name | Unit | Provenance | Aggregation | Formula / definition |
| --- | --- | --- | --- | --- | --- |
| `api.availability` | API availability | % | derived | avg | Minutes with ≥1 successful response ÷ minutes with any observation × 100. No observation → `unknown`, never 100. |
| `api.requests` | Total requests | requests | extension | sum | Requests observed by the middleware pipeline, summed over the window. |
| `api.rps` | Requests per second | req/s | derived | avg | `api.requests` ÷ seconds in window. Never stored. |
| `api.success_rate` | Successful request rate | % | derived | avg | 2xx ÷ all responses × 100. 3xx is separate and not a failure. |
| `api.client_error_rate` | Client error rate | % | derived | avg | (4xx − 401 − 403 − 429) ÷ all responses × 100. |
| `api.server_error_rate` | Server error rate | % | derived | avg | 5xx ÷ all responses × 100. The only class counted as a backend failure. |
| `api.latency.p50` | Response time P50 | ms | extension | avg of bucket p50 | Median from raw request samples per endpoint. Never averaged from endpoint percentiles. |
| `api.latency.p95` | Response time P95 | ms | extension | avg of bucket p95 | 95th percentile from raw samples. |
| `api.latency.p99` | Response time P99 | ms | extension | avg of bucket p99 | 99th percentile from raw samples. |
| `api.concurrent` | Concurrent requests | requests | extension | avg | In-flight requests at the sample instant. |
| `api.rate_limited` | Rate-limited requests | requests | derived | sum | 429 responses. Counted separately from client/server errors. |
| `api.exceptions` | Unhandled exceptions | exceptions | extension | sum | Exceptions reaching the pipeline's terminal handler. |
| `api.bytes.in` | Request volume | bytes | extension | sum | Request body bytes, excluding headers. |
| `api.bytes.out` | Response volume | bytes | extension | sum | Response body bytes, excluding headers. |
| `backend.cpu` | CPU utilisation | % | extension | avg | Process CPU % over the sample interval. |
| `backend.memory` | Process memory | MB | extension | avg | Resident working set. |
| `backend.heap` | Managed heap | MB | extension | avg | Managed heap size after last GC. |
| `backend.gc` | GC pause time | ms | extension | avg | Pause duration per GC event. |
| `backend.threadpool` | Thread pool utilisation | % | extension | avg | Busy thread-pool workers ÷ available. |

## 2. Database metrics

| Key | Name | Unit | Provenance | Aggregation | Notes |
| --- | --- | --- | --- | --- | --- |
| `db.query_latency` | Query latency P95 | ms | source | avg | Engine-reported; remote SQL Server. |
| `db.failed_operations` | Failed database operations | operations | source | sum | Reported failures. |
| `db.tx_failures` | Failed transactions | transactions | extension | sum | Needs transaction instrumentation. |
| `db.deadlocks` | Deadlocks | deadlocks | source | sum | Engine-reported. |
| `db.connections` | Active connections | connections | source | avg | Engine-reported. |
| `db.pool` | Connection pool utilisation | % | source | avg | Active ÷ pool size. |
| `db.size` | Database size | GB | source | avg | Engine-reported. |
| `db.storage` | Storage availability | % | source | avg | Engine-reported. |
| `db.long_queries` | Long-running queries | queries | source | avg | Queries beyond the long-query threshold. |

Engine support is declared in `DB_METRIC_SUPPORT`: metrics an engine does not expose are shown as `unsupported` or `unavailable` — never as zero. Core SQL Server and mobile SQLite support subsets; see `contracts.js`.

## 3. Mobile metrics

| Key | Name | Unit | Provenance | Aggregation | Notes |
| --- | --- | --- | --- | --- | --- |
| `mobile.launches` | Application launches | launches | extension | sum | Launch event per session start. |
| `mobile.dau` | Daily active users | devices | derived | avg | Distinct pseudonymous devices with a session in the day. |
| `mobile.errors` | Runtime errors | errors | extension | sum | JavaScript runtime errors, grouped by fingerprint. |
| `mobile.timeouts` | Request timeouts | requests | extension | sum | Client-side request timeouts. |
| `mobile.startup.p50` | Cold startup P50 | ms | extension | avg of bucket p50 | From raw launch samples. |
| `mobile.startup.p95` | Cold startup P95 | ms | extension | avg of bucket p95 | From raw launch samples. |
| `mobile.sync_success` | Mobile sync success rate | % | derived | avg | Successful mobile sync runs ÷ attempts. |
| `device.reporting` | Devices reporting | devices | derived | avg | Devices with telemetry inside the reporting threshold. |

Offline sessions are a supported state and are excluded from failure rates.

## 4. Licensing metrics

| Key | Name | Unit | Provenance | Aggregation |
| --- | --- | --- | --- | --- |
| `license.validations` | License validations | evaluations | source | sum |
| `license.failures` | Licensing failures | evaluations | derived | sum |

Expiration data is not reported by the Windows service and is never assumed.

## 5. Health thresholds and classification

Thresholds live in `health.js` (`THRESHOLDS`):

- `higherIsBetter`: API availability, sync success rate, mobile sync success.
- `lowerIsBetter`: API error rate, sync backlog records, P95 latency budgets.
- A stale feed (`ageMs > staleAfterMs`) forces `unknown`; it can never be healthy.
- Roll-up order: `unreachable` > `unhealthy` > `degraded` > `unknown` > `healthy` (`HEALTH_RANK`).
- Clinic operational health is `clinicHealth()`. Overview “Healthy clinics” and Clinics “Healthy clinics” use this same roll-up for the same snapshot clock and telemetry staleness: service reachability, Core connectivity, sync freshness, backlog, license and security activity.
- Estate component health is `computeHealth()`. That roll-up covers Backend API, remote database, sync engine and Windows service fleet. It is a different population from clinic operational health and is not used for the healthy-clinic counts.

## 6. Percentile rules

- Percentiles come from raw samples or compatible histogram/series buckets (`percentile(values, ratio)` in `metrics.js`, `percentileOf` in `api-metrics.js`).
- Averaging stored percentile values across endpoints is prohibited; an aggregate P95 must be recomputed from the underlying distribution.
- Insufficient samples → `null` / "insufficient samples", not a low value.

## 7. Crash and stability metrics

- **Crash-free sessions %** = (1 − crashed sessions ÷ sessions in window) × 100, over the same window and population. Sessions denominator is required; missing sessions → `null`.
- **Native crash rate %** = crash reports ÷ sessions × 100, kept distinct from JavaScript runtime error rate.
- Crash grouping key = sanitized fingerprint (exception type + top in-app frame + category).
- Delayed uploads are counted in the window of `occurredAt`, not `uploadedAt`.

## 8. Regression rules

`REGRESSION_RULES` (per `REGRESSION_METRIC`, 11 metrics) define direction, minimum sample size and threshold. A verdict is only `detected` when the sample gate and threshold are both met; otherwise the state is `insufficient_samples` or `within_threshold`. `evaluateRegression()` never claims statistical significance beyond the rule. `DETECTION_METHOD` records `threshold_shift` or `insufficient_samples`.

## 9. Trace metrics

- Trace duration = wall-clock span window: latest span end − earliest span start (not the sum of overlapping spans).
- Self time = span duration minus the union of direct children's intervals.
- Coverage = instrumented span time ÷ wall-clock window; uninstrumented gaps are reported as gaps, never fabricated.
- Max concurrency = peak overlapping span count within the window.
- Missing parents / partial sampling → trace `status: incomplete`.

## 10. Telemetry pipeline metrics

Computed from collector heartbeats and backlog: source state (`healthy`, `degraded`, `stalled`, `silent`), `lastReceivedAt`, `backlog`, `coveragePct`, `sampled`. These describe the monitoring pipeline itself and never modify monitored-system health.

## 11. Metric dependency summary

Most metrics derive from a small number of shared raw measurements (request samples, sync runs, license evaluations, crash reports, spans, usage events). The full mapping is in `DATA_SOURCE_MAPPING.md`.
