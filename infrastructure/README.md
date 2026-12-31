# Infrastructure

Hosting and environment notes for the independent monitoring repository.

## Frontend

The console is a static Vite SPA. Build it from `frontend/`:

```bash
npm ci
npm run build
```

Serve `frontend/dist/` from any static host that can fall back to `index.html` for nested routes. Vite preview does this locally with `npm run preview`.

## Secrets and environment

The mock console needs no runtime secrets and no Base44 environment variables.

Do not commit `.env`, `.env.local` or production credentials. If a later HTTP provider needs a public API base URL, document it in `frontend/.env.example` and keep secrets on the server.

## Out of scope

This directory does not contain deployment pipelines for a production backend, database provisioning or a connection to the existing Dentrooper 360 infrastructure.
