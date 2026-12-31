# Dentrooper 360 Monitor — frontend

Local mock operations console. This package is a static Vite SPA using React, TanStack Router, TanStack Query, Tailwind and the existing monitoring design system.

All data is produced by the seeded simulation engine behind `createMockProvider`. The console covers the full monitoring module set and 63 simulation scenarios. It does not call Base44 or the Dentrooper 360 production systems.

## Requirements

- Node.js 24.22.1 (`>=24.22.1 <25`)
- npm

## Commands

Run these from `frontend/`:

```bash
npm ci
npm run dev
npm test
npm run lint
npm run typecheck
npm run build
npm run preview
```

`npm run dev` serves the app at http://localhost:5173.

`npm run preview` serves `dist/` and supports refresh of nested routes such as `/clinics/cust_meridian`.

## Hosting

The production output is a static SPA in `dist/`. Direct navigation to a nested route requires the host to rewrite unknown paths to `index.html`. `public/_redirects` provides that fallback for hosts that honour Netlify-style redirect files. Vite preview already applies SPA fallback.

## Source layout

```text
src/
  main.jsx                 SPA entry
  router.jsx               TanStack Router + Query client
  routes/                  file-based routes
  context/MonitoringProvider.jsx
  lib/monitoring/          contracts, engine, mock provider, tests
  components/              monitoring UI and shadcn primitives
```

JSDoc contracts live in `src/lib/monitoring/contracts.js`. Do not migrate this package to TypeScript unless a later task asks for it.
