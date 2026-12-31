# Progressive type checking

The frontend remains JavaScript with JSDoc. This repository does not migrate the application to TypeScript.

## Strategy

1. Keep JSDoc on monitoring contracts and pure helpers.
2. Enable `checkJs` only for stable, DOM-free modules.
3. Expand the checked set when a module can pass without unrelated refactors.
4. Do not add blanket `@ts-nocheck` or `@ts-ignore` suppressions to force a green check.

## Current command

From `frontend/`:

```bash
npm run typecheck
```

The first checked set is:

- `src/lib/format.js`
- `src/lib/monitoring/contracts.js`
- `src/lib/monitoring/random.js`

These modules are pure or nearly pure and already carry JSDoc. React components, the simulation engine and view builders stay outside `checkJs` until their types can be tightened without a broad rewrite.

## Later expansion

Good next candidates, once they type-check cleanly:

- `src/lib/monitoring/health.js`
- `src/lib/monitoring/metrics.js`
- other pure view helpers

UI components should wait until JSDoc on props is consistent. Unused template primitives have already been removed.
