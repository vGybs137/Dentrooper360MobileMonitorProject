# AGENTS.md

## Project context

This is the independent Dentrooper 360 Monitor monorepo. The runnable application is the mock monitoring console in `frontend/`. Backend, database, contracts and infrastructure directories are documentation-only boundaries.

The console is a local mock development environment. All telemetry is simulated. Do not introduce Base44, production authentication substitutes or a connection to the existing Dentrooper 360 systems.

## Working rules

- Keep changes focused on the requested task.
- Write JavaScript/JSX only in the frontend. Do not add TypeScript application files.
- Preserve the monitoring provider seam, simulation engine, design system and existing modules.
- Do not replace mock data with a real API unless a later approved task asks for it.
- Do not scaffold .NET projects, database schemas or OpenAPI production specs unless a later approved task asks for it.
- Never commit credentials, local env files, generated output or production data.
- `frontend/src/routeTree.gen.ts` is generated. Never edit or commit it.

## Frontend conventions

- File-based TanStack Router routes live in `frontend/src/routes/`.
- The SPA entry is `frontend/src/main.jsx`. There is no TanStack Start server runtime.
- Path alias `@/` maps to `frontend/src/`.
- Monitoring reads go through the provider in `frontend/src/lib/monitoring/provider.js`.
- Data-layer tests use `node:test` under `frontend/src/lib/monitoring/__tests__/`.
- Install, test, lint and build from `frontend/` with npm. Do not add Nx, Turborepo or npm workspaces.

## Documentation

Authoritative docs live under `docs/`. Link to them. Do not copy monitoring specifications into other directories.

Start with [`README.md`](README.md) and [`docs/README.md`](docs/README.md).
