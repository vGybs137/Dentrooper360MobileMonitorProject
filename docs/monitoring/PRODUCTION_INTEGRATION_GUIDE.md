# Production Integration Guide — Dentrooper 360 Monitor

How to replace the simulated data with real telemetry APIs without changing the UI.

## 1. Provider abstraction

The application reads all data through one object created in `frontend/src/context/MonitoringProvider.jsx`:

```js
const [provider] = useState(() => createMockProvider({ seed: 20260101, tickMs: 2500 }));
```

`provider.js` documents the contract (`MonitoringProvider` typedef). The UI calls only:

- Read methods: the 40 `get*` operations listed in `API_SPECIFICATION.md` §2.
- Lifecycle: `kind`, `subscribe(listener)`, `getSnapshot()`, `start()`, `stop()`.
- Controls (simulation only): `controls.{pause, resume, reset, triggerScenario, clearScenario, setSpeed}`.

Components never import the engine, catalog, metrics or random modules. `useMonitoringQuery` wraps each read in TanStack Query and appends `snapshot.version` to the query key so a push invalidates the right views.

## 2. Mock-only dependencies to remove

| Dependency | Used by | Replacement |
| --- | --- | --- |
| `createMockProvider`, `engine.js`, `catalog.js`, `metrics.js`, `random.js`, `observability.js`, `advanced/*` | `MonitoringProvider.jsx`, tests | `createHttpProvider(baseUrl)` |
| `snapshot` from `useMonitoring()` | detail panels (`buildXDetail(snapshot, …)`), `ClinicFilter` clinics list, incidents detail, licensing detail, traces/databases/releases pages, `SimulationControls` | Detail endpoints (`get*Detail`), `getClinicsMonitor` facets, stream invalidation |
| `controls` (`SimulationControls`, Settings "Reset simulation") | `SimulationControls.jsx`, `settings.jsx` | Hidden when `provider.kind !== "mock"`; keep Settings preferences only |
| `SCENARIOS`, `BUFFER_LIMITS` | Settings, scenario picker | Remove from production settings |
| `snapshot.version` in query keys | `useMonitoringQuery.js` | Increment a client-side `version` counter on each SSE push |

The mock-specific controls and scenario picker must be gated on `provider.kind === "mock"` (or removed) in production.

## 3. Steps to replace mock data

1. Implement `frontend/src/lib/monitoring/http-provider.js` exporting `createHttpProvider({ baseUrl, getToken, EventSourceImpl })` with the same surface:
   - Each `get*` method issues `GET {baseUrl}/<path>` with the documented query params, encodes `filters`/`sort` as JSON or individual params, and returns the response body unchanged (the response shapes are the current view-model shapes).
   - `subscribe(listener)` opens `GET {baseUrl}/stream` (SSE); on `snapshot`/`heartbeat` events it updates `version` and notifies listeners.
   - `getSnapshot()` returns `{ version, lastTelemetryAt, paused: false, scenarioKey: null, customers: [] }` or the clients list is fetched once through a `getClinicsMonitor` call and cached.
   - Detail reads call the corresponding detail endpoints instead of building from a snapshot.
2. Switch the factory in `MonitoringProvider.jsx` (or a small `createProvider()` module) based on configuration, e.g. `import.meta.env.VITE_MONITORING_API_URL`; keep the mock as the default for local development and tests.
3. Replace direct `buildXDetail(snapshot, …)` calls in pages with `useMonitoringQuery([...], () => provider.getXDetail(...))`; the components already accept the same detail shapes.
4. Gate simulation controls and scenario picker on `provider.kind === "mock"`.
5. Run the existing tests (`npm test`) — the provider contract test and view tests remain valid; add an HTTP provider test with a stubbed fetch.
6. Run `npm run lint` and `npm run build`.

## 4. Authentication integration

- The monitoring API requires an authenticated internal user (Bearer token). The console is an internal app; reuse the platform session/token provider rather than building a new login.
- If the app is restricted to internal users, keep access invite-only and verify the caller's role server-side.
- Never ship telemetry API credentials in the frontend; the console calls the monitoring API, which holds upstream credentials.
- Errors: 401 → re-authenticate; 403 → show forbidden state; 503 → show unavailable state (never healthy).

## 5. Live event integration

- SSE endpoint `/stream` pushes thin invalidation notices (`{ version, generatedAt, stale, kinds }`).
- On each notice increment the query-key version (via the provider's `subscribe` listener) so visible queries refetch.
- Reconnect with exponential backoff; on reconnect use `Last-Event-ID`.
- Fall back to 30 s polling if SSE fails twice.
- The mock's `subscribe` fires on every simulation tick; the HTTP provider must match the "notify then reads return newer data" semantics.

## 6. Caching and request cancellation

- TanStack Query caches per query key (range, scope, filters, sort, page, version, staleAfterMs); `staleTime: Infinity` with explicit invalidation on push.
- The HTTP provider must accept an `AbortSignal`; update `useMonitoringQuery` to pass one from the query function context (`({ signal }) => queryFn({ staleAfterMs, signal })`).
- Detail queries use `enabled` flags and should cancel when the selection changes.
- Avoid refetch storms: coalesce rapid SSE pushes (e.g. debounce 250 ms) before bumping `version`.

## 7. Large dataset handling

- Every list endpoint is paginated; the UI already renders one page at a time (`manual` DataTable mode) and never loads the full dataset.
- Time series are aggregated server-side per bucket; the UI only receives bucket arrays.
- The trace waterfall must be capped: render spans lazily or virtualized above ~500 spans; the API should cap spans per trace and report truncation.
- Logs/events/requests are server-filtered and sorted; the UI does not scan loaded rows in manual mode.
- The mock buffers are bounded; production retention is defined in `MONITORING_REQUIREMENTS.md`.

## 8. Configuration requirements

- `VITE_MONITORING_API_URL` (or equivalent runtime config) for the API base URL.
- Settings in the browser (`theme`, `simulationSpeed`, `staleAfterSeconds`, `autoPauseHidden`) remain local; production should keep `staleAfterSeconds` (freshness threshold) and theme, and drop simulation-only settings.
- Backend configuration: telemetry store connection, retention, sampling rate, SSE fan-out, auth issuer/audience.

## 9. Production build requirements

- `npm run build` from `frontend/` must succeed. The console is a static SPA; nested routes need an `index.html` fallback on the host.
- No secrets in client code. A future HTTP provider may read a public API base URL from `VITE_*`, but credentials stay on the backend.
- The mock console currently runs with no authentication. Production authentication is a later backend phase and must not be replaced by an insecure local substitute.
- Confirm lint, tests and the production build pass before publishing.

## 10. Privacy and security considerations

- Do not transmit patient data, medical records, credentials, tokens, raw request/response/sync payloads, or user-entered text; enforce sanitization at collection and again at the API boundary (allowlist metadata keys).
- Crash stack traces and breadcrumbs must be sanitized before storage and display; span attributes restricted to `SPAN_ATTRIBUTE_ALLOWLIST`.
- Usage analytics must remain aggregate and pseudonymous; no per-employee drill-down.
- Logs, events and traces may contain clinic and device identifiers — restrict access to authorized internal users and apply row-level access control on the API.
- IP addresses are only present in the authentication audit data that the source table already stores; do not add IP collection elsewhere.
- Keep all monitoring read-only: no device unlock/unpair, session revocation or licensing administration endpoints.

## 11. Migration checklist

- [ ] HTTP provider implements all 40 read operations + `subscribe`
- [ ] Detail reads no longer depend on `snapshot`
- [ ] Simulation controls gated/removed for production
- [ ] SSE invalidation and reconnect tested
- [ ] Abort/cancellation wired through `useMonitoringQuery`
- [ ] Auth token flow and 401/403/503 states verified
- [ ] Sanitization verified on logs, crash, span, metadata fields
- [ ] `npm test`, `npm run lint`, `npm run build` pass
