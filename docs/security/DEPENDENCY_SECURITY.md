# Dependency security assessment

Assessment date: 31 December 2026.  
Package manager: npm, lockfile at `frontend/package-lock.json`.  
Commands: `npm ci`, then `npm audit` and `npm ls --all` from `frontend/`.

This document distinguishes production and development dependencies, direct and transitive packages, reachable versus unused functionality, and remaining risk. It does not treat `npm audit fix --force` as an acceptable remediation.

## Baseline before Base44 removal

The Base44 export installed 594 packages and reported 10 audit findings: 6 high, 2 moderate and 2 low.

## After Base44 and Cloudflare removal

Removing the Base44 SDK, Vite plugin, TanStack Start, Cloudflare plugin and Wrangler reduced the tree to 491 packages and 4 findings:

| Package | Severity | Direct | Reachability | Notes |
| --- | --- | --- | --- | --- |
| `js-yaml` | high | transitive | development tooling pulled by ESLint | Advisory GHSA-2xrw-5p2q-h55j, range `>=4.0.0 <4.3.3`. Compatible upgrade is the preferred fix. |
| `postcss-selector-parser` | moderate | transitive | Tailwind/PostCSS build | Advisory GHSA-67xj-gfww-g738. Compatible upgrade is the preferred fix. |
| `quill` via `react-quill-new` | low | transitive of a direct unused template package | unused by the monitoring console | Advisory GHSA-v3m3-f69x-jf25. Removing the unused editor is safer than a forced major downgrade. |
| `react-quill-new` | low | direct unused template dependency | unused | Same as above. |

## Unused template dependencies

The Base44 starter left packages that the monitoring console does not import, including Stripe, TanStack AI, rich-text/editor, PDF, map, 3D, confetti, date libraries, unused shadcn primitives and `next-themes`. Those packages increase install surface even when the UI never loads them. Confirmed unused packages were removed rather than upgraded.

Direct packages retained after usage checks:

- Runtime: React, React DOM, TanStack Router, TanStack Query, Recharts, Lucide, Tailwind merge helpers, Sonner, and the Radix primitives used by the remaining UI kit (`button`, `dropdown-menu`, `select`, `sheet`, `skeleton`, `sonner`, `switch`, `tooltip`).
- Development: Vite, ESLint, `eslint-plugin-react`, `eslint-plugin-react-hooks`, Tailwind/PostCSS, TypeScript for `checkJs`, and the TanStack Router Vite plugin.

`sonner` now follows the console theme provider. `next-themes` was unused by the monitoring application after that change and was removed.

## Compatible remediations applied

- `js-yaml` overridden to `4.3.3` (same major as the ESLint tree; 5.x was not introduced).
- `postcss-selector-parser` overridden to `6.1.6` (same major as the Tailwind/PostCSS tree; 7.x was not introduced).
- Stale Base44-era overrides for unused packages such as `undici`, `sharp` and `jspdf` were removed.

`npm audit fix --force` was not run. No uncontrolled major-version upgrades were introduced for existing monitoring dependencies.

## Post-hardening result

`npm audit` from `frontend/` reports **0 vulnerabilities**. The installed tree is 435 packages.

No unresolved npm advisories remain in the current lockfile. Future dependency changes should re-run `npm audit` and document any new findings with the same production/development, direct/transitive and reachability distinctions.

## Remediation rules

- Apply compatible security upgrades where the advisory is reachable.
- Remove unused template packages after verifying they are not imported.
- Do not run `npm audit fix --force`.
- Do not introduce uncontrolled major-version upgrades.
