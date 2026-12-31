# Repository architecture

## Purpose

Dentrooper 360 Monitor is an independent operations console. This repository holds the current mock frontend and the empty boundaries for a later backend, database, contracts and infrastructure.

## Layout

| Path | Responsibility |
| --- | --- |
| `frontend/` | React monitoring SPA, mock provider, simulation engine and frontend tests |
| `backend/` | Future ASP.NET Core monitoring API. Documentation only |
| `database/` | Future monitoring storage. Documentation only |
| `contracts/` | Pointers to JSDoc and monitoring contract documents. OpenAPI comes later |
| `infrastructure/` | Static hosting and environment notes |
| `docs/` | Authoritative documentation, organised by responsibility |

The repository does not use Nx, Turborepo or npm workspaces. The frontend keeps its own `package.json` and `package-lock.json`.

## Frontend runtime

- React 19, Vite, TanStack Router file-based routes, TanStack Query
- Tailwind and the existing monitoring design system
- JavaScript with JSDoc contracts
- Static SPA hosting. TanStack Start and Cloudflare Workers were removed because SSR was already disabled and the monitoring routes use no server functions
- Node.js 24.22.1 LTS. Fonts are served from `frontend/public/fonts/`

## Data flow

```text
UI routes and components
        │
        ▼
MonitoringProvider (one live snapshot)
        │
        ▼
createMockProvider  →  simulation engine
```

The provider seam is the only intended replacement point for a future HTTP client. The mock provider and simulation engine stay in the frontend for local development and tests.

## Backend and database

No production API, schema, ingestion pipeline or authentication is implemented. Those belong to later approved phases.

## Documentation rule

Monitoring specifications remain under `docs/monitoring/`. Other directories link to those files instead of copying them.
