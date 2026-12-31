# Dependency security assessment

Assessment date: 31 December 2026.
Package manager: npm, lockfile at `frontend/package-lock.json`.
Command: `npm audit` from `frontend/`.

This document distinguishes production and development dependencies, direct and transitive packages, reachable versus unused functionality, and remaining risk. It does not treat `npm audit fix --force` as an acceptable remediation.

## Baseline before Base44 removal

The Base44 export installed 594 packages and reported 10 audit findings: 6 high, 2 moderate and 2 low.

## After Base44 and Cloudflare removal

Removing the Base44 SDK, Vite plugin, TanStack Start, Cloudflare plugin and Wrangler reduced the tree to 491 packages and 4 findings:

| Package | Severity | Direct | Reachability | Notes |
| --- | --- | --- | --- | --- |
| `js-yaml` | high | transitive | development tooling if pulled by ESLint or similar | Advisory GHSA-2xrw-5p2q-h55j, range `>=4.0.0 <4.3.3`. Compatible upgrade is the preferred fix. |
| `postcss-selector-parser` | moderate | transitive | Tailwind/PostCSS build | Advisory GHSA-67xj-gfww-g738. Compatible upgrade is the preferred fix. |
| `quill` via `react-quill-new` | low | transitive of a direct unused template package | unused by the monitoring console | Advisory GHSA-v3m3-f69x-jf25. Removing the unused editor is safer than a forced major downgrade. |
| `react-quill-new` | low | direct unused template dependency | unused | Same as above. |

## Unused template dependencies

The Base44 starter left packages that the monitoring console does not import, including Stripe, TanStack AI, rich-text/editor, PDF, map, 3D, confetti and date libraries. Those packages increase install surface even when the UI never loads them. Confirmed unused packages should be removed rather than upgraded.

## Remediation rules

- Apply compatible security upgrades where the advisory is reachable.
- Remove unused template packages after verifying they are not imported.
- Do not run `npm audit fix --force`.
- Do not introduce uncontrolled major-version upgrades.

## Remaining risk

Until unused packages are removed and compatible upgrades are applied, the remaining advisories stay documented here. After the hardening stage, this file must be updated with the post-remediation `npm audit` result.
