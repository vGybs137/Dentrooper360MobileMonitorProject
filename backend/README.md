# Backend

This directory is a reserved boundary for a future monitoring API.

The anticipated stack is C#, ASP.NET Core and Entity Framework Core. That architecture is **not approved** and is **not implemented** here.

Do not add a .NET project, production endpoints, authentication, telemetry ingestion or background workers in this directory until a later phase is approved.

Until then, the frontend continues to use the local mock provider documented in [`../docs/monitoring/API_SPECIFICATION.md`](../docs/monitoring/API_SPECIFICATION.md). The eventual authoritative HTTP specification will be OpenAPI. This repository does not generate a speculative production OpenAPI document during the monorepo foundation work.
