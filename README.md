# Dentrooper 360 Monitor

Independent monorepo for the Dentrooper 360 operations console.

This repository is a **local mock development environment**. All telemetry on screen is simulated. No production data is collected, and the console does not require a Base44 account, subscription, API key or hosted Base44 infrastructure.

See [`docs/README.md`](docs/README.md) for the documentation index.

## Repository layout

```text
frontend/          React monitoring console (Vite SPA)
backend/           Future ASP.NET Core API boundary — documentation only
database/          Future monitoring storage boundary — documentation only
contracts/         Shared contract notes; JSDoc remains authoritative for now
infrastructure/    Hosting and environment notes
docs/              Architecture, monitoring specs, migration and security reports
.github/workflows/ Frontend CI
```

The approved structure does not use Nx, Turborepo or npm workspaces. Install and run the console from `frontend/`.

## Getting started

Node.js 24.22.1 (24.x LTS) and npm are required. The verified runtime is Node.js 24.22.1. Use the repository `.nvmrc` / `.node-version` files.

```bash
cd frontend
npm ci
npm run dev      # http://localhost:5173
npm test
npm run build
npm run preview  # serve the production build, including nested-route refresh
```

Detailed setup is in [`docs/development/SETUP.md`](docs/development/SETUP.md).

## What the mock console covers

The console preserves the existing monitoring modules: Overview, Clinics, Authentication and Security, Synchronization, Outbox Queues, Windows Services, Backend API, Mobile Application, Databases, Devices, Licensing, System Logs, Live Events, Distributed Traces, Crash Monitoring, Releases, Usage Analytics, Telemetry Health, Incidents and Settings.

Simulation uses one seeded mock provider and **63** scenarios. The mock provider and simulation engine remain the local data source until a later HTTP provider is approved.

## Documentation

- [`docs/README.md`](docs/README.md) — documentation index
- [`docs/architecture/REPOSITORY.md`](docs/architecture/REPOSITORY.md) — monorepo architecture
- [`docs/monitoring/SYSTEM_OVERVIEW.md`](docs/monitoring/SYSTEM_OVERVIEW.md) — monitoring architecture and modules
- [`docs/migration/BASE44_MIGRATION.md`](docs/migration/BASE44_MIGRATION.md) — Base44 extraction and independence work
- [`docs/migration/IMPLEMENTATION_REPORT.md`](docs/migration/IMPLEMENTATION_REPORT.md) — foundation migration results
- [`docs/security/DEPENDENCY_SECURITY.md`](docs/security/DEPENDENCY_SECURITY.md) — dependency audit assessment

## Later work

Backend implementation, database schema, telemetry ingestion and production authentication are out of scope for this repository foundation. Those directories currently contain documentation only.
