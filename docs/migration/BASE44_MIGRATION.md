# Base44 migration report

## Starting point

The repository began as a Base44 export of the Dentrooper 360 monitoring console. The original export commit is tagged `base44-export-baseline`.

The mock console already ran without a Base44 login, but the repository still depended on Base44 hosting, plugins, SDK clients, auth boilerplate, analytics hooks and starter documentation.

## Decisions

- Keep React, Vite, TanStack Router, TanStack Query, Tailwind, shadcn/ui, Recharts, JavaScript and JSDoc.
- Move the existing frontend into `frontend/` with `git mv` so history is preserved.
- Replace TanStack Start with a static Vite SPA. SSR was already disabled, and the monitoring routes used no server functions.
- Remove Base44 SDK, Vite plugin, scripts, auth boilerplate, middleware, analytics, error reporting, AI gateway helpers, hosting config and Base44 environment files.
- Keep the mock provider and simulation engine. Do not connect to production Dentrooper 360 systems.
- Do not add a fake production login.

## Removed Base44 surface

- `@base44/sdk` and `@base44/vite-plugin`
- `Base44Scripts` and Base44 media helpers
- Auth pages, `AuthContext`, Base44 client and middleware
- TanStack Start, Cloudflare Vite plugin, Wrangler and Worker entry files
- `base44/` configuration
- Base44 npm policy exemption
- Base44 starter instructions in `AGENTS.md`

## Runtime requirement

A fresh clone must install and run from `frontend/` with npm only. The console must not require `VITE_BASE44_*` variables.

## Remaining work after independence

Unused Base44-era template packages may still be present until the dependency-hardening stage. Production authentication, the HTTP provider and backend services remain later phases.
