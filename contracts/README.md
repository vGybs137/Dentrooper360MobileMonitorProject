# Contracts

Shared contract notes for the monitoring platform.

## Current source of truth

The monitoring console is still JavaScript with JSDoc. The authoritative in-repo contracts are:

- `frontend/src/lib/monitoring/contracts.js`
- `frontend/src/lib/monitoring/metric-catalog.js`
- [`../docs/monitoring/DATA_CONTRACTS.md`](../docs/monitoring/DATA_CONTRACTS.md)
- [`../docs/monitoring/API_SPECIFICATION.md`](../docs/monitoring/API_SPECIFICATION.md)
- [`../docs/monitoring/METRIC_DEFINITIONS.md`](../docs/monitoring/METRIC_DEFINITIONS.md)

## Future HTTP contract

The eventual authoritative HTTP API specification will be OpenAPI, produced when the backend phase is approved. This directory does not contain a speculative OpenAPI file, and the HTTP provider is not implemented in this foundation task.

Do not copy the monitoring documents into this directory. Link to the single sources above.
