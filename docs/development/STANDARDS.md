# Repository standards

## Language and formatting

- Frontend application code is JavaScript and JSX.
- Use 2-space indentation, LF line endings and a final newline. See the root `.editorconfig`.
- Prefer named exports for shared modules.
- Keep monitoring calculations in `frontend/src/lib/monitoring/`. Components render view models; they do not own domain formulas.

## Naming

- Route files follow TanStack Router conventions: `clinics.$customerId.jsx`, `_app.jsx`.
- Monitoring identifiers stay synthetic: `cust_*`, `dev_*`, `svc_*`, `evt_*`.
- Documentation files use uppercase snake case, matching the existing monitoring documents.

## Environment and secrets

- The mock console needs no secrets.
- Never commit `.env`, `.env.local`, credentials, generated `dist/` output or production data.
- Never put secrets in `VITE_*` variables.
- `frontend/.env.example` documents optional future public configuration only.

## Git

- Work on feature or refactor branches.
- Keep migration stages in separate commits.
- Do not merge to `main` unless explicitly authorized.

## Package management

- Use npm and the lockfile in `frontend/`.
- CI installs with `npm ci`.
- Use Node.js 24.22.1. See `.nvmrc` and `frontend/package.json` `engines`.
- Do not introduce Nx, Turborepo or npm workspaces unless a later task approves them.
