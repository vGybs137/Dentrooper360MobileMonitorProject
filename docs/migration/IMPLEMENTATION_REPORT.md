# Migration implementation report

Status: foundation accepted subject to the corrections below, on `refactor/monorepo-foundation`.

The Base44 export baseline is preserved as tag `base44-export-baseline` at `d439f4a`. This branch tracks `origin/refactor/monorepo-foundation` and has not been merged to `main`.

## Outcome

The repository is an independent monitoring monorepo. The runnable application is the mock operations console in `frontend/`. It runs as a static Vite SPA with TanStack Router file-based routes. No Base44 account, subscription, API, environment variable or hosted infrastructure is required.

Backend, database, contracts and infrastructure directories contain documentation boundaries only. Production API endpoints, schemas, telemetry ingestion, background processing, production authentication and a connection to the existing Dentrooper 360 systems were not implemented.

## Commit history

| Stage | Commit | Summary |
| --- | --- | --- |
| Baseline | `d439f4a` | Original Base44 export, tagged `base44-export-baseline` |
| 2 | `fccca8c` | Relocate the monitoring frontend into `frontend/` |
| 3 | `347cdd5` | Repair ignore paths after the frontend relocation |
| 4 | `cb69bb3` | Remove Base44 hosting and convert to an independent TanStack Router SPA |
| 5 | `a1f0ee2` | Establish monorepo boundaries and replace Base44 starter documentation |
| 6 | `837f2cd` | Add repository standards, `checkJs` type checking and frontend CI |
| 7 | `eb3205f` | Harden lint reporting, unused dependencies and npm audit findings |
| 8 | `62ff853` | Correct clinic mobile ages, duplicate `ago` labels and stale console copy |
| 9 | `9ed6a2b` | Record regression results, remaining limitations and technical debt |
| 10 | `c1a0a74` | Record the stage 9 verification commit |
| 11 | `3a8dee9` | Apply foundation acceptance corrections for CI, runtime, clinic health and fonts |
| 12 | `98bbb58` | Record passing CI results and fail `npm test` if coverage drops below 175 tests |

This report is on `refactor/monorepo-foundation`. The branch has not been merged to `main`.

## Architecture decisions

- The existing React, Vite, TanStack Router, TanStack Query, Tailwind, shadcn/ui, Recharts, JavaScript and JSDoc stack is preserved.
- TanStack Start was removed. SSR was already disabled, and the monitoring routes used no server functions. TanStack Router file-based routing remains.
- Nx, Turborepo and npm workspaces were not introduced. `frontend/package.json` and `frontend/package-lock.json` stay inside `frontend/`.
- The mock provider and simulation engine remain the local data source. Mock data was not replaced with a real API.
- The eventual HTTP contract will be OpenAPI. Existing JSDoc and monitoring documents remain authoritative for now.
- Supported runtime is Node.js 24.22.1, the verified 24.x LTS release. `package.json` `engines` is `>=24.22.1 <25`. `.nvmrc` and `.node-version` pin that version. Compatibility with Node.js 20 is not claimed.

## Base44 independence

Confirmed unused Base44 surface was removed after usage checks: SDK, Vite plugin, scripts, auth boilerplate, middleware, analytics, error reporting, AI gateway helpers, Cloudflare hosting and Base44 environment files.

Runtime network inspection of the production preview at `http://localhost:4173` showed requests only to `localhost:4173`. Fonts are served from `/fonts/`. No Base44 or Google Fonts hosts appeared. The console is labelled as a local mock development environment.

## Foundation acceptance corrections

### FND-001 — CI test discovery

GitHub Actions run `52973940639` failed during `npm test` because the quoted glob in the previous test script was not expanded on Linux.

`npm test` now runs `frontend/scripts/run-tests.js`, which lists `src/lib/monitoring/__tests__/*.test.js` and passes the explicit file list to `node --test`. The command fails if no test files are discovered, if fewer than 18 test files are found, or if fewer than 175 tests pass.

### FND-002 — Runtime version consistency

Local verification used Node.js 24.22.1. The previous CI job used Node.js 20.

Vite 8 requires `^20.19.0 || >=22.12.0`. TanStack Router and the router plugin require Node.js 20.19 or later. TypeScript 7 requires Node.js 16.20 or later. The verified runtime for this repository is Node.js 24.22.1. Node.js 20 is end-of-life and was not used for the passing local verification, so it is not claimed as supported. Node.js 26 was not verified.

### FND-003 — Clinic health consistency

Overview previously counted healthy clinics with `computeHealth()`, the estate component roll-up. Clinics used `clinicHealth()`, the clinic operational roll-up. Those populations differed.

Clinic operational health is now `clinicHealth()` on both pages for the same snapshot clock and telemetry staleness. Overview “Degraded clinics” counts every clinic that is not healthy and is labelled that way. Clinics “Degraded” counts clinics whose operational state is degraded; failing and unknown clinics are shown separately. Estate component health remains `computeHealth()` for Backend API, remote database, sync engine and Windows service fleet. See [`METRIC_DEFINITIONS.md`](../monitoring/METRIC_DEFINITIONS.md).

Regression coverage is in `clinic-health-consistency.test.js`: normal operation, service outage, degraded clinics, stale telemetry and missing telemetry.

### FND-004 — External runtime dependencies

Google Fonts links were removed from `index.html`. Inter and JetBrains Mono are served from `frontend/public/fonts/` under the SIL Open Font License 1.1.

### FND-005 — Documentation consistency

Current console copy no longer describes Settings, navigation or mobile performance using outdated phase language. Historical phase reports remain in `docs/history/`.

## Verification

Commands below were run from `frontend/` on Node.js `v24.22.1` and npm `11.19.1`.

| Check | Result |
| --- | --- |
| `npm ci` | 434 packages installed; lockfile engines `>=24.22.1 <25` |
| `npm run lint` | ESLint with JSX recognition; 0 errors, 0 warnings |
| `npm test` | 18 files discovered; 175 tests, 175 passed, 0 failed |
| `npm run typecheck` | `tsc -p tsconfig.checkjs.json` passed for `format.js`, `contracts.js` and `random.js` |
| `npm run build` | Vite 8.2.6 production build succeeded; `dist/fonts/` contains the local woff2 files |
| `npm audit` | 0 vulnerabilities; 435 packages |
| Scenario registry | Scenario menu lists 63 items |

The previous verified suite had 170 tests. Five tests were added for Overview/Clinics health consistency. No existing tests were removed.

Local verification ran on Windows with Node.js 24.22.1 and discovered 18 files and 175 passing tests. GitHub Actions then executed the same `npm test` command on `ubuntu-latest` and `windows-latest`.

### GitHub Actions

The first push of this branch produced run [`52973940639`](https://github.com/vGybs137/Dentrooper360MobileMonitorProject/actions/runs/52973940639) on `c1a0a74`. The Ubuntu job failed at `npm test`. Type-check and production build were skipped.

Correction commit `3a8dee9` produced run [`52976506283`](https://github.com/vGybs137/Dentrooper360MobileMonitorProject/actions/runs/52976506283). Both matrix jobs completed successfully, including Test, Type-check and Production build.

Commit `98bbb58` produced run [`52977766840`](https://github.com/vGybs137/Dentrooper360MobileMonitorProject/actions/runs/52977766840). Both matrix jobs completed successfully:

| Job | Test | Type-check | Production build | Job result |
| --- | --- | --- | --- | --- |
| `frontend (ubuntu-latest)` job `164029157393` | success | success | success | success |
| `frontend (windows-latest)` job `164029157117` | success | success | success | success |

Lint, `npm ci` and `npm audit` also succeeded on both jobs. The run duration was 59 seconds. The only annotations were GitHub’s Node.js 20 deprecation warning for `actions/checkout@v4` and `actions/setup-node@v4`, which were forced onto Node.js 24.

GitHub job logs require a signed-in session and were not transcribed here. Local Windows `npm test` discovered 18 files and executed 175 passing tests. The same command now fails unless at least 18 files and 175 tests pass, so the successful Ubuntu and Windows Test steps for `98bbb58` confirm that coverage on both operating systems.

### Browser verification

Pages were checked by rendered headings and content, not by HTTP status alone.

Rendered on the production preview after the correction build:

- Overview, Clinics, clinic detail `/clinics/cust_meridian`
- Mobile Application, Settings

Additional behaviour:

- With the simulation paused, Overview and Clinics both reported the same healthy-clinic count and the same last-telemetry timestamp.
- Windows service outage made Overview healthy clinics `0` and Clinics healthy clinics `0`. Clinics showed 5 degraded and 3 unreachable. Overview “Degraded clinics” showed `8` with the context `not healthy`. Estate health remained a separate roll-up (`2 of 4 components healthy`).
- Inter and JetBrains Mono loaded from `/fonts/`. Runtime hosts were only `localhost:4173`.
- Settings data-source copy describes the local mock simulation and does not use phase language.
- Production preview served nested route `/clinics/cust_meridian`.

Earlier migration verification also rendered Devices, device detail, Incidents, Authentication and Security, Synchronization, Outbox Queues, Windows Services, Licensing, Backend API, Databases, System Logs, Live Events, Traces, Crash Monitoring, Releases, Usage Analytics and Telemetry Health.

### Nested-route hosting

`frontend/public/_redirects` rewrites unknown paths to `index.html`. Vite preview already applies SPA fallback. Any other static host must provide the same rewrite.

## Display-defect corrections

Stage 8, kept separate from the structural migration:

- Clinic Last Mobile now uses a duration derived from last seen, then `formatAge`.
- Surfaces that already called `formatAge` no longer append a second ` ago`.
- Sidebar and README copy describe the local mock console and 63 scenarios.

## Remaining limitations and technical debt

- The console is still a local simulation. It does not collect or transmit production telemetry.
- Backend, database, HTTP provider, OpenAPI specification and production authentication remain later work.
- `checkJs` covers only the first stable module set. React components and the simulation engine stay outside type checking until they can pass without a broad rewrite.
- Overview “Degraded clinics” and Clinics “Degraded” use different labels by design: Overview counts every clinic that is not healthy; Clinics counts the degraded operational state and reports failing and unknown clinics in the KPI context.
- Static hosting other than Vite preview must be configured with an `index.html` fallback for nested routes.
- Historical monitoring reports in `docs/history/` and the monitoring audit keep their original phase language.

## Constraints still in force

Do not merge this branch to `main` until explicitly authorized. Do not implement the backend or database as part of this foundation task.
