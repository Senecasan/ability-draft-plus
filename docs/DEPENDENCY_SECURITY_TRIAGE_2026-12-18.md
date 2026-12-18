# Dependency security triage — 2026-12-18

## Snapshot

Source: the `npm audit --json` report uploaded by CI run
[50213522643](https://github.com/Senecasan/ability-draft-plus/actions/runs/50213522643).

- 0 critical advisories
- 0 high advisories
- 22 moderate advisories
- 0 low / informational advisories

This is a dependency inventory, not a claim that every reported path is exploitable by the application. Applicability depends on whether the vulnerable API is reachable with attacker-controlled input in the way described by each advisory.

## Runtime dependency path requiring remediation

| Package | Locked version | Path | Assessment |
|---|---:|---|---|
| `electron-updater` | 6.8.9 | direct production dependency | Its dependency range is `semver ~7.7.3`. |
| `semver` | 7.7.4 | hoisted production dependency of `electron-updater` | Affected by GHSA-rfgr-cjwv-66j6; the fixed v7 release is 7.8.6. |

The advisory describes a denial-of-service condition in version-range parsing when a long crafted sequence of `v` / `=` characters reaches range APIs such as `new Range()`, `validRange()` or `satisfies()`. The issue is synchronous CPU consumption; package presence alone does not establish that this application exposes an attacker-controlled range to those APIs.

**Disposition:** runtime dependency path confirmed; exploitability in the application's concrete call path still needs verification. Remediation should pin only the `electron-updater -> semver` edge to the patched 7.8.6 line, regenerate `package-lock.json` with npm, then validate `npm ci`, both TypeScript projects, unit tests, production build and Windows packaging. Do not downgrade `electron-updater` to an older version just to silence npm's suggested fix.

Advisory: https://github.com/advisories/GHSA-rfgr-cjwv-66j6

## Development / packaging dependency groups

The corresponding entries below are marked `dev: true` in the current lockfile. They are present in the developer/build environment, not normal application runtime dependencies.

| Direct / root tool | Locked version | Vulnerable transitive group | Notes |
|---|---:|---|---|
| `electron-builder` | 26.18.1 | `app-builder-lib`, `dmg-builder`, `@electron/asar`, `@electron/universal`, `glob`, `minimatch` | Packaging toolchain. Upstream compatibility is relevant because forcing ESM-only minimatch 11 into a CommonJS consumer can break packaging. |
| `drizzle-kit` | 0.31.11 | `@esbuild-kit/*`, nested `esbuild` 0.18.20 | Development schema tooling. |
| `cheerio` | 1.2.0 | `cheerio-select`, `css-select`, `css-what` 6.2.2 | Development scraper / enrichment tooling. css-what advisories affect untrusted selector parsing/serialization; this is not in the shipped production dependency tree. |
| `potrace` | 2.1.8 | `jimp` 0.14.0, `@jimp/*`, `phin` 2.9.3 | Development asset-generation tooling. |

The full audit report also lists the affected transitive package names and advisory identifiers. Several `npm audit` suggested fixes are downgrades (for example to older `electron-builder`, `drizzle-kit`, `cheerio`, `potrace` or `electron-updater` releases); those suggestions must not be applied mechanically.

Upstream context for electron-builder's minimatch / asar compatibility:
- https://github.com/electron-userland/electron-builder/issues/10683
- https://github.com/electron-userland/electron-builder/releases

css-what advisories:
- https://github.com/advisories/GHSA-4x64-245j-54h4
- https://github.com/advisories/GHSA-2xp8-p559-r942
- https://github.com/advisories/GHSA-9j36-46c5-8qff

## Next actions

1. Confirm production-only audit output separately with `npm audit --omit=dev`; keep the full development audit as a separate report.
2. Inspect whether any app-controlled or remotely supplied version range reaches semver range-parsing APIs. Apply the 7.8.6 override only to the `electron-updater` subtree, regenerate the lockfile with npm and validate the full Windows pipeline.
3. Upgrade development tools to compatible patched releases when upstream publishes a stable combination. Do not force minimatch 11 into a CommonJS consumer without an integration test.
4. Keep this inventory updated whenever `package-lock.json` changes. A lower npm audit count is not by itself proof of application-level exploitability or of a working Windows installer.

No runtime dependency or lockfile change is made by this triage document.
