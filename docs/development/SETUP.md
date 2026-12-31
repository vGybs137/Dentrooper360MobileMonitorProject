# Development setup

This is a local mock development environment. No Base44 account, API key or hosted Base44 service is required.

## Requirements

- Node.js 24.22.1, the verified 24.x LTS runtime (`engines`: `>=24.22.1 <25`)
- npm 10 or later recommended
- Git

The repository pins this runtime in `.nvmrc` and `.node-version`. GitHub Actions reads `.nvmrc`. Compatibility with Node.js 20 is not claimed: Node 20 is end-of-life, and the previous CI job used Node 20 while local verification used Node 24.

Confirm with:

```bash
node -v
npm -v
```

## Fresh clone

```bash
git clone <repository-url>
cd Dentrooper360MobileMonitorProject
cd frontend
npm ci
npm run dev
```

Open http://localhost:5173.

## Useful commands

From `frontend/`:

| Command | Purpose |
| --- | --- |
| `npm run dev` | Vite development server |
| `npm test` | Discovers `src/lib/monitoring/__tests__/*.test.js` and runs the `node:test` suites |
| `npm run lint` | ESLint |
| `npm run typecheck` | Progressive `checkJs` over stable monitoring modules |
| `npm run build` | Production SPA build into `dist/` |
| `npm run preview` | Serve the production build with nested-route fallback |

## Environment

The mock console needs no environment variables. Do not create a Base44 `.env` file. If a later integration needs a public API URL, add it to `.env.example` and keep secrets out of the client bundle.

## Production build locally

```bash
cd frontend
npm run build
npm run preview
```

Then open a nested route such as http://localhost:4173/clinics and refresh the page. The SPA fallback must return the console, not a 404.
