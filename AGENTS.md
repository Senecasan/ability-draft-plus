# Ability Draft Plus — Agent Guidelines

Authoritative maintenance and architecture guide for **Ability Draft Plus** (v3.3.0+, Electron 40 + `electron-vite` 5 + TypeScript strict).

## Workflow & Collaboration Rules

- **Discuss before changing code:** During analysis or debugging, present findings and proposed changes first and **wait for explicit user approval** before editing code.
- **Never bump the version:** Never modify `package.json` `"version"` or run `npm version` in PRs or bugfixes — version moves only on an official release with a user-named `X.Y.Z` (flag `.github/workflows/train-model.yml`'s `npm version minor` conflict before triggering a retrain).
- **Releases vs. merges & stacked PRs:** Merges to `main` never auto-release; squash-merge stacked PRs bottom-up and restack downstream branches (`git rebase --onto main <old-base> <branch>`, `--force-with-lease`).
- **Live-stream CPU safety:** Heavy builds/tests tank OBS stream FPS (worse than a broken overlay); propose before running heavy commands if the user may be streaming.
- **Evidence-first debugging:** Read `%APPDATA%/ability-draft-plus/logs/main.log` and `gsi-captures/` first (keep `gsi-captures/` active in production). If GSI shows disconnected, check the Dota `.cfg` port vs. stream port first.

## Process & Package Map

Four Electron / Vite targets + one Node worker + standalone Twitch extension subpackages:

- **Main process (`src/main/`)**: Owns all services (`createXxxService` factories), `sql.js` database, `AppStore` (`@zubridge/electron`), `DraftStore` (main-only ephemeral draft session state), `ocr-service` (`tesseract.js`), `stream-server-service` (`127.0.0.1` HTTP + SSE + `/gsi`), `auto-rescan-service`, `twitch-publisher-service`, `topbar-seat-service`, and `window-tracker-service` (`koffi` Win32 FFI).
- **ML worker (`src/main/workers/ml-worker.ts`)**: `worker_threads` worker (NOT `UtilityProcess`) running `onnxruntime-node` (FP16 MobileNetV2 on CPU), `sharp` slot cropping, and NCC template matching.
- **Preload (`src/preload/`)**: Context-isolated bridges (`control-panel.ts`, `overlay.ts`) exposing `electronApi` + `@zubridge`.
- **Renderers (`src/renderer/`)** — 4 Vite SPA entry points:
  1. `control-panel/`: Main dashboard window (React 19 + shadcn/ui + Tailwind CSS v4 + `@tanstack/react-table` + `konva`/`react-konva`).
  2. `overlay/`: Transparent click-through game overlay (`window-manager.ts`) + persistent WGC `getUserMedia` `capture-agent.ts` (hand-written CSS, no Tailwind).
  3. `stream/`: OBS Browser Source tournament draft board served by `stream-server-service` at `/stream` + `/events` SSE (no preload, no Electron API).
  4. `picks/`: OBS Browser Source in-game team strips + URL configurator served at `/picks` + `/picks/events` SSE (persisted to `userData/picks-view.json`).
- **Core (`src/core/`)**: Pure domain logic (`database/`, `domain/`, `gsi/`, `ml/`, `ocr/`, `resolution/`, `scraper/`, `stream/`).
- **Shared (`src/shared/`)**: Typed IPC channel contracts (`ipc/api.ts`), shared types (`types/`), constants (`constants/`).
- **Twitch subpackages (`twitch/{catalog,ebs,frontend}`)**: Separate npm packages outside the Electron installer (`out/**` only ships); see `twitch/AGENTS.md`.
- **External sibling repos** (referenced by dev scripts/docs, outside this repo): `../ad_data_gather_script` (still referenced by dev-only data capture, model-tile, and diagnostic tooling; its original tag builder is unavailable) and `../tiarinhino.com` (website + live Tag Lab at `abilitydraftplus.com`).

## Hard Architecture Invariants

### Dependency Boundaries & IPC
- **`src/core/` MUST have ZERO Electron imports.** Pure TypeScript only — this keeps the Vitest suite fast without Electron. Never break this boundary.
- **Database access goes strictly through repositories** (`src/core/database/repositories/*`). Never query `sql.js` directly from services, handlers, or renderers.
- **Typed IPC is the sole channel inventory**: `IpcInvokeMap`, `IpcSendMap`, and `IpcOnMap` in `src/shared/ipc/api.ts`. Keep context isolation on, `nodeIntegration` off, and sandboxed CSP intact on HTML entries.
- **Never block high-frequency ticks on SQLite**: GSI payloads (up to 2 Hz) and auto-rescan ticks should read cached state, not repeat expensive DB queries.

### Database (`sql.js` + Drizzle ORM)
- **WASM SQLite, NO native DB drivers**: `sql.js` runs in-memory and writes via explicit `dbService.persist()`.
- **Schema & migrations**: `SCHEMA_SQL` (`CREATE TABLE IF NOT EXISTS`) in `src/core/database/schema.ts` + Drizzle table objects must stay in lockstep. `runColumnMigrations()` in `src/main/services/database-service.ts` diffs Drizzle tables against live SQLite and auto-adds missing nullable columns plus casts historical text-typed numeric values. Any `NOT NULL` addition requires explicit migration logic; keep `tests/unit/main/services/database-migration.test.ts` green.
- **`sql.js` `run()` quirk**: `run()` returns the `Database` instance (`result.changes` is always `undefined`). Use `SELECT`-before-`UPDATE` or `db.getRowsModified()`.
- **Prepared statement memory leak patch**: `drizzle-orm` `0.45.2` leaked a WASM prepared statement on `.all()`. `patches/drizzle-orm+0.45.2.patch` (applied by `postinstall`) fixes it and `tests/unit/core/database/statement-leak.test.ts` enforces it. Never upgrade `drizzle-orm` without testing/removing this patch carefully.

### Overlay Window, Click-Through & Lifecycle
- **1px width shrink (`window-manager.ts`)**: Fullscreen transparent overlays on Windows break `setIgnoreMouseEvents(..., { forward: true })` if they cover exact display bounds. The `width - 1` adjustment is an intentional Windows fix — do not remove it.
- **Focus & hotkeys**: Overlay uses `alwaysOnTop(true, 'screen-saver')` and `showInactive()`. It never holds keyboard focus, so in-window key handlers do not fire during gameplay — use `globalShortcut` (`Control+Shift+S` / `Control+Shift+R`), registered on activation and unregistered on close.
- **Overlay CSS**: Use `contain: strict`, `will-change: transform`, and `rgba()` backgrounds. **NEVER use `backdrop-filter: blur()`** over transparent game overlays.
- **Control panel minimization**: Activating a visible overlay minimizes the control panel so it cannot contaminate scan captures over windowed Dota. Background mode (`overlayBackgroundMode`) skips minimization.
- **Background mode (`overlayBackgroundMode`)**: Creates a NEVER-SHOWN overlay (`show: false`, `backgroundThrottling: false`) so `capture-agent.ts` stays alive for fast `getUserMedia` grabs while scan hotkeys bypass the renderer (`backgroundMode` branch in `src/main/ipc/index.ts`). Do NOT "optimize" background mode by closing the overlay window (closing resets `DraftStore` and drops the stream board). Do NOT enable `setIgnoreMouseEvents(true, { forward: true })` on invisible background windows.
- **GSI dependency & auto-close**: Dota GSI (`POST /gsi`) is hosted by `stream-server-service` (`127.0.0.1`). Overlay auto-close (`src/core/gsi/overlay-lifecycle.ts`) awaits `autoRescan.finalizeDraft()` (which waits for any in-flight scan before checking `mlStatus`, then drains card OCR with `OCR_FINAL_PASS_SETTLE_TIMEOUT_MS`), suppresses control-panel restore/focus on close, ignores `gamePhase: null` dropouts, and restarts the preview clock via `classifyHeroSelectionReentry`.

### Capture, ML Worker, Template Matching & Card OCR
- **Screen capture**: Electron `desktopCapturer` + `capture-agent.ts` (`getUserMedia`) via `game-frame-capture.ts`. Never reintroduce child-process screenshot tools. `cached-window-capture-service.ts` falls back cleanly to `screenshot-service.ts` (`getSources` window -> full display).
- **ML contract (`resources/model/`)**: `ability_classifier_fp16.onnx` + `class_names.json` must match; class count is dynamic (validated at init, never hardcode). Preprocessing feeds **raw `0–255` float32** (`[batch, 96, 96, 3]`) because the ONNX graph contains an internal `Rescaling` layer. Keep **FP16** on CPU (DirectML exists behind config but stays off pending validation; INT8 collapsed accuracy twice). Retrains MUST pass `--fine-tune` (verify `"Fine-tuned top block: yes"` in `report.md` and A/B test on `low-conf-pool` / `low-confidence-pool`); never set a `tusk_snowball` threshold override `>= 0.5` or add blind `ML_CLASS_THRESHOLD_OVERRIDES`.
- **Pool vs. Pick recognition**:
  - Pool slots: MobileNetV2 ONNX classifier (`confidence >= 0.9`, else Unknown; Unknown pool slots retry up to `POOL_RETRY_MAX_ATTEMPTS`).
  - Picked ability slots: Border-inset NCC template matching (`src/core/ml/template-matcher.ts`) against `userData/stream-icons/abilities` scoped by box type (36 pool standards vs. 12 pool ultimates, with unrestricted fallback at `PICK_TEMPLATE_FALLBACK_MIN_NCC`). Revalidates CDN icons older than 7 days with cache-busting queries.
- **Ability Draft board & hero rules**: Facets are gone; every board slot holds 1 ability except Jakiro E (`liquid_fire`/`liquid_ice`), Troll W (`whirling_axes_melee`/`_ranged`), and Invoker/Kez random pools (Invoker's ult is a random ultimate from a hero outside the lobby). Legitimately missing slots: `arc_warden`, `meepo`, `ogre_magi`, `rubick`, `morphling` (no Ult); `crystal_maiden`, `morphling` (no E). Anything else with 2+ abilities/slot or `NULL ability_order` belongs in `SLOT_METADATA_OVERRIDES`. DB hero names use npc tokens (`necrolyte`, `obsidiandestroyer`, `monkey_king`); `zeus` maps from npc `zuus` as the sole legacy-token alias in the original 127-model seed, while Bex uses the `bex` token directly as the 128th runtime model. Player-card hero names always render in English regardless of Dota client language.
- **Draft tracking & sequencing (`src/core/domain/`)**:
  - Playing-mode model picks come **ONLY from card OCR** (`model-picks-from-ocr.ts`), keyed by `poolHeroOrder` so corrected reads update in place. Never reintroduce tile diffing or turn-timing model attribution.
  - Ability picks are tracked per card BOX GROUP (`pick-attribution.ts`): the 3 standard boxes are an unordered SET (Dota reorders them as picks land); the ultimate box is fixed.
  - Draft timeline orders picks by `seenAtS` against `src/core/gsi/draft-clock.ts` (`LATE_PICK_GRACE_S`), **never** by pick count (`k`-th pick != `k`-th turn).
  - GSI ability-bar fallback (`gsi-pick-fallback.ts`) recovers and latches picks when scans missed them.
- **Card OCR (`src/main/services/ocr-service.ts`)**: Runs a 3-pass cascade (`sparse` -> `darkText` threshold -> `auto`), short-circuits on `"NO HERO"`, supports thin-letter `"Io"` (`matchThinTwoLetterHero`), scopes to the 12 pool heroes with a `0.85` unscoped full-roster fallback (`OCR_UNSCOPED_MIN_SIMILARITY`), and drops strips queued before a session reset.
- **GSI seat mapping**: GSI lobby `slotIndex` order != draft `hero_order` row order (`slot 0 != row 0`). Always key wire payloads by draft row and translate in-game overlays via `seats`. Playing mode resolves seats via `topbar-seat-service.ts` (`core/domain/topbar-seats.ts` + `core/ml/topbar-portraits.ts`); spectating mode joins GSI heroes/names/in-game abilities (`slot-row-correlation.ts`, `gsi-pick-fallback.ts`).

### Scoring, Tags & Role-Aware Suggestions
- **Scoring formula (`src/core/domain/scoring.ts`)**: `0.4 * winrate_norm + 0.6 * inverted_pick_order_norm` (pick-order clamped `1.0–50.0`). Top-tier recommendations cap at `10`.
- **Layered scoring stack**: Global -> Personal shrinkage (`K=20`) -> Role (`src/core/domain/role-scoring.ts` + `shift-axes.ts`) -> Top-tier (`top-tier.ts`).
- **Role-off bit-identity invariant**: `roleMode: 'off'` or missing shifts MUST stay bit-identical to pre-role scoring except for intentional role-independent verdicts (`roleMust`/`roleAvoid` covering all 5 positions, overrated damp, Aghs stacking boost, skill-point-sink damp, `melee_only`/`ranged_only` inert filter, `requires` gates).
- **Generated tag/hero data**: `resources/data/ability_tags.json` and `resources/data/hero_meta.json` are generated by `npm run data:ability-tags` from source inputs and validated overrides under `resources/data/source/`. Ability tags come from the migrated `ability_tags.seed.json`; hero metadata combines the migrated `hero_meta.seed.json` with the separate `hero_meta.runtime_additions.json` input and reviewed overrides. **Never hand-edit the generated JSONs**. Keep runtime-only chassis additions out of the migrated seed: the shadow game-data builder uses that seed to assign `migrated_unverified` provenance, while new runtime additions must remain `unreviewed` in the shadow profiles. Runtime additions may contain source-derived hero chassis metadata only; do not infer ability tags, role verdicts, Ability Draft availability, or ML recognition labels. Keep the closed vocabularies in `src/core/domain/ability-tags.ts` synchronized with the generator. Apply reviewed damage profiles separately with `npm run data:damage-profiles`. Use `board-tag-profile.ts` for board-wide tag counts rather than re-walking `selectedAbilities`.
- Runtime SQLite roster rows are separately declared in `resources/data/source/hero_database.runtime_additions.json`. Apply them idempotently to bundled and existing user databases; preserve empirical statistics on rows already supplied by Windrun. The Windrun prune step must keep these manifest abilities. The Bex seed has four Q/W/E/R slot rows only; its Ability Draft evidence remains community-reported, so do not mark availability as verified or seed innate/upgrade/helper rows as draftable.
- **Tag curation rules**: Keep a tag only when the voiced advice ("covers your missing X") is genuinely accurate. `melee_only`/`ranged_only` apply ONLY to truly inert abilities (never "works but worse"; cleave works on ranged models in current AD). `pick_asap` is visual-only and must never enter score calculation.


### Patch-aware game-data snapshots

- The shadow catalogue under resources/data/current/ is generated by npm run data:game:build, npm run data:game:refresh and npm run data:game:check. Never hand-edit generated snapshot files or connect them to runtime scoring until a separate migration stage has parity tests and explicit approval.
- resources/data/source/game-data.lock.json separates the manually verified Valve gameplay patch and official patch-note citation from the independently pinned Dotaconstants commit. Refreshing Dotaconstants must never change the gameplay patch automatically.
- Dotaconstants is a catalogue/chassis source, not proof of Ability Draft eligibility or exact mechanics. Catalogue presence alone must never create a recommendation, functional tag, role verdict or special interaction. Missing information is unknown.
- Migrated ability and hero profiles retain their provenance state; do not describe them as verified for the current gameplay patch without a review record. New hero models start with needs_review and empty curated tags.
- Preserve Ability Draft-only aliases carried by migrated profile IDs even when absent from ordinary hero_abilities lists. Keep explicit rename aliases reviewable; never guess renames by fuzzy name matching.
- Windrun remains a statistical performance source. Do not mix win-rate/pick-position data into the game catalogue or use it as a source of mechanical truth.


### Unified game-data profile contract

- Generated `resources/data/current/ability_profiles.json` and `hero_profiles.json` are schema v2, self-contained profiles joined to their catalogue identity. The catalogue remains a separate source/diff ledger.
- Every catalogue ability must have exactly one profile row. Do not equate profile existence with Ability Draft availability: `abilityDraftAvailability: "unknown"` is the safe default until evidence establishes availability.
- `review.status: "migrated_unverified"` means legacy curated data was carried forward, not revalidated for the pinned gameplay patch. New catalogue records use `unreviewed`; `reviewed` requires a concrete reviewed patch and evidence/confidence.
- Keep functional ability tags and hero-model tags inside their closed vocabularies. Validate `requires`, `combos`, `with`, `viaUpgrade`, role position lists and model references before snapshot publication.
- Never synthesize a functional tag, role verdict, Ability Draft availability flag or exact special interaction from a name, description, owner, or profile absence. Missing knowledge is unknown.


### Recommendation engine boundary

- `src/core/domain/recommendation-engine.ts` is a pure shadow evaluator, not the live scan/overlay scorer. Keep it free of Electron, filesystem, network and direct database imports.
- Keep empirical base statistics, empirical ability synergy and empirical model synergy as separate inputs/factors from functional tags and exact special interactions. Do not silently fold a profile judgement into the base statistic.
- Team-need weights are explicit inputs; missing profile/tag data must contribute neutral evidence, not a negative verdict. Migrated-unverified profile semantics are shrunk toward neutral.
- Enforce Ability Draft availability only from an explicit unavailable state or exclusion from the actual scanned pool. Unknown availability is a warning, not a rejection.
- Exact requires, roleAvoid, model-inert filters and deny combos may become hard constraints only after their profile is reviewed for a concrete patch with medium/high confidence; model-inert checks also require a medium/high-confidence review of the hero-model profile. Resolve conditional with-tags against the same player's picks, never across teammates.
- Any future runtime integration must be a separate change with legacy-parity tests, reviewed-patch coverage checks, and an explanation/reason contract for the overlay.


### Recommendation shadow / parity integration

- `src/core/domain/recommendation-profile-index.ts` parses only the generated schema-v2 profile artifacts. Keep the loader in the Electron main process and the parser/adapters in pure `src/core/domain/` code.
- A missing or malformed profile artifact or manifest disables the shadow evaluator. The profile parser MUST bind review provenance to `manifest.gamePatch`; profiles reviewed against another patch are downgraded to `migrated_unverified` and cannot activate hard constraints. Never silently substitute `ability_tags.json`, infer profile data from ability names, or treat a missing profile as a negative capability.
- `src/core/domain/recommendation-shadow.ts` is read-only diagnostic plumbing. Its report may be logged by `scan-processing-service.ts`, but MUST NOT enter `OverlayDataPayload`, IPC maps, DraftStore, stream/Twitch projections, legacy scoring, candidate ordering, or UI state.
- Build shadow candidates exclusively from the accepted, observed, unpicked scan pool. Keep global Windrun ability score, ability-pair synergy lift, hero-model synergy lift, functional profile tags and team needs as separate factors.
- Use measured `synergyIncrease` rather than raw paired win rate as empirical synergy evidence. Weight multiple pair samples only by their available sample counts; omit unsupported lift values.
- Preserve schema-v2 `viaUpgrade` metadata. Upgrade-derived capability tags MUST remain inactive unless the corresponding Shard/Scepter ownership is positively observed in the local GSI snapshot; do not infer item ownership for teammates or enemies.
- Map drafted ability rows to players with `hero_order` and preserve the two five-seat teams. Resolve picked hero models only from a positive model assignment or an explicit local model selection. Never infer ownership from an unassigned pool tile or by elimination.
- Only a single unambiguous active role may activate role-specific evaluator constraints. Multi-position selections must not be collapsed into a guessed role.
- Shadow disagreement is diagnostic, not a bug verdict. Do not change or remove legacy score paths until replay-fixture parity, candidate coverage, reason provenance, and explicit promotion approval are completed in a separate stage.
- Stage 3.20 synthetic replay fixtures are contract tests only; never describe their aggregate agreement/overlap as real-match parity. Record actual accepted scan/replay traces separately before setting promotion thresholds.
- Stage 3.21 replay capture is disabled by default and only available in unpackaged builds with **ABILITY_DRAFT_REPLAY_CAPTURE=1**. It must write only normalized, local-only snapshots with seat indices; never capture screenshots, raw OCR, player names, Steam/account IDs or match IDs, and never upload the records.
- Keep replay capture bounded, atomic and deduplicated. It must remain outside overlay payloads, IPC, DraftStore, stream/Twitch projections and live scoring. Synthetic fixtures and real captured traces must remain clearly distinguished.
- Stage 3.22 offline replay audit must accept only snapshots with the explicit accepted-runtime-scan marker and schema-version validation. It must never count synthetic contract fixtures as real captures or mutate/upload collected files.
- Stage 3.23 replay schema v2 may add only normalized draft context: phase from connected GSI hero-selection clock, side from the known My Spot seat half, pool slot completeness, and unambiguous picked-model attribution. Missing evidence stays unknown/partial; never synthesize identity for unreadable OCR slots.
- A connected accepted scan with unknown My Spot may be captured only as the existing `my_spot_unknown` disabled shadow report with an empty candidate list; do not perform extra statistical queries or invent a ranking to improve coverage.
- Group captures with a random local draft-session token, never a Dota match/account/player identifier. Report snapshot counts separately from distinct draft sessions; use session-weighted descriptive metrics so repeated scans do not count as independent matches.
- Keep offline audit compatibility for schema-v1 snapshots, but label them legacy/unsegmented rather than inventing session or context values.
- Keep replay audit metrics descriptive. Exact replay proves determinism only; first-pick agreement, top-k overlap, profile coverage and blocker rates are not automatic promotion thresholds.
- Keep unreadable OCR slots anonymous. Replay fixtures must not synthesize ability IDs for unknown rows or add candidates that are absent from the accepted, observed unpicked pool.
- Replay coverage should include both five-seat teams, draft phases, known/unknown My Spot, positive and ambiguous model attribution, observed pool depletion, unreviewed profile semantics and positively observed local GSI upgrades.

### Team strategy aggregation

- `src/core/domain/team-strategy.ts` aggregates profile evidence; keep it pure and separate allied and enemy capabilities.
- Do not infer precise spell counters, BKB/dispel interactions or damage mechanics from functional tags. Enemy tag counts are factual capabilities only.
- Resolve conditional `with` tags against the same player's picks; pool candidates use only the drafter's dependencies.
- Keep migrated/unreviewed confidence visible in coverage. Unknown profile/tag data must be reported in diagnostics, not treated as proof that a team lacks the capability.
- Pool supply must be based on the actual observed unpicked pool and must use the same medium/high-confidence patch-review gate for unavailable metadata as the recommendation evaluator.
- Team-need priority is a contextual ranking signal only; it must not override empirical statistics or become a hard draft rule.


### Upstream game-data monitoring and promotion

- `npm run data:game:upstream-check` and `.github/workflows/game-data-upstream-watch.yml` are read-only monitors. They may create/update a GitHub issue when the pinned Dotaconstants revision differs from upstream, but must never update the source lock, generated catalogue, gameplay patch metadata or runtime.
- A Dotaconstants SHA change is not proof of a new Dota gameplay patch. Never derive `gamePatch` or Valve patch-note metadata from a commit timestamp, application version, Windrun patch list or upstream content date.
- `npm run data:game:refresh` is an explicit maintainer operation. Run it only after inspecting the candidate catalogue diff and manually verifying Valve patch notes/Ability Draft eligibility. Do not call it from a schedule or CI job.
- Every promotion must preserve the read-only review report, inspect additions/removals/renames/model ownership and keep unverified semantic data as unknown. Do not auto-approve tags, requirements, role verdicts, interactions or availability flags.

### Localization (`i18n`)
- **8 supported languages** in `SUPPORTED_LANGUAGES` (`src/shared/constants/defaults.ts`): `en`, `ru`, `zh-CN`, `es`, `pt-BR`, `uk`, `fil`, `fi`, across 10 namespaces (80 JSON files across `control-panel`, `overlay`, `stream`, `picks`).
- `tests/unit/renderer/i18n-locales.test.ts` fails on any key or interpolation drift from `en`.
- Main process MUST pass i18n keys + params, never raw English strings (see `FeedbackStatus`).

## Verification & Build Commands

> [!IMPORTANT]
> **Typecheck caveat:** Root `tsconfig.json` has `"files": []` with project references, so running `npm run typecheck` (`tsc --noEmit`) checks **0 files**! Always run both referenced configs explicitly until `tsconfig.json` / `package.json` is fixed.

```bash
# 1. Real TypeScript checks (both required!)
npx tsc --noEmit -p tsconfig.node.json
npx tsc --noEmit -p tsconfig.web.json

# 2. ESLint & Formatting
npm run lint
npm run format:check

# 3. Unit tests (pure core + mocked main/renderer)
npm test
npx vitest run tests/unit/renderer/i18n-locales.test.ts   # Targeted run

# 4. Build & E2E (note: `npm run build` triggers `prebuild` -> scripts/prepare-app-config.mjs)
npm run build
npm run test:e2e

# 5. Project workspace checks (use local skills scripts)
node .agents/skills/i18n-sync/scripts/check-i18n.mjs
node .agents/skills/quality-and-release/scripts/audit-seed-data.mjs
```

## Coding Conventions, `@DEV-GUIDE` & Security
- Strict TypeScript (`no any`, `no @ts-ignore`), ESLint 9 flat config, Prettier (`singleQuote: true`, `semi: false` — see `.prettierrc.json`).
- Non-trivial files carry `// @DEV-GUIDE:` header comments. **Keep them accurate when changing behavior** in the same commit.
- Use `electron-log` scoped loggers (`log.scope('...')`).
- Never commit `.env` or generated `resources/app-config.json`. Keep `CLIENT_TAG` (`CLIENT_TAG_PARAM = 'idf'`, `loadClientTag()`) independent of `loadApiConfig()`; never document or speculate on its external purpose in code, comments, docs, or commit messages. Validate `http:`/`https:` before `shell.openExternal`. Channel tokens live in `Metadata` only (never `AppStore` / `settings:get`).
- Conventional commits (`feat:`, `fix:`, `chore:`, `docs:`, `test:`, `perf:`). Releases trigger on `vX.Y.Z` tags (`release.yml`), not merges to `main`.
