# Patch-aware Game Data Pipeline

## Purpose

Stages 3.14–3.15 create a versioned, reviewable snapshot of the Dota game catalogue and complete, normalized hero/ability profiles without changing the live recommendation path. The current runtime continues to load the existing ability_tags.json and hero_meta.json files. Data under resources/data/current is a shadow snapshot until a later migration stage.

The pipeline separates three kinds of information:

- Catalogue data identifies heroes and abilities in the pinned Dotaconstants revision.
- Functional profiles preserve migrated, curated tags and relationships from the current seed files. The builder does not infer semantic tags from descriptions or numbers.
- Special interactions remain a small, explicit registry. Similar tags do not establish an exact interaction.

Windrun remains the empirical statistics source. It is not treated as an authority for game catalogues, Ability Draft eligibility, or exact mechanics.

## Commands

- npm run data:game:build — build from the immutable Dotaconstants revision pinned in the lock file.
- npm run data:game:refresh — explicitly resolve the latest Dotaconstants master commit, update the source pin and rebuild. Run only after reviewing the upstream diff and confirming the gameplay-patch alignment.
- npm run data:game:check — offline schema, reference, source-pin and artifact-hash checks.
- npm run data:game:upstream-check — read-only comparison of the pinned Dotaconstants revision with upstream master.

Before updating the gameplay patch, review Valve's official gameplay patch notes and update both gamePatch and patchNotes in resources/data/source/game-data.lock.json. Then run the normal build command. Do not infer the gameplay patch from a Dotaconstants commit date, app version, client build, or Windrun's latest patch value. Refreshing Dotaconstants updates only its own source revision and never verifies the patch alignment by itself. The refresh command is an explicit maintainer operation, not a scheduled workflow.


## Upstream monitoring and manual patch promotion (stage 3.18)

The `data:game:upstream-check` command and `.github/workflows/game-data-upstream-watch.yml` workflow detect when Dotaconstants master differs from the pinned SHA. The workflow can be started manually, runs on pushes to the stage-3.18 working branch for validation, and is scheduled weekly after it is merged to the default branch.

The monitor is deliberately read-only:

- It fetches the latest upstream SHA, downloads the candidate catalogue and validates it against the current profile seeds.
- It compares the candidate catalogue with the current snapshot and reports additions, removals, explicit aliases, source-record changes and hero field changes.
- It writes only a GitHub Actions step summary/output. It does not update the source lock, generated snapshot, gameplay patch metadata, ability profile semantics or runtime package.
- When the upstream revision differs, it opens or comments on one GitHub issue for manual review. It does not open a code PR or auto-run `data:game:refresh`.

A changed Dotaconstants SHA is not proof of a new Dota gameplay patch. Before promoting a source revision, manually inspect the Valve patch notes, confirm Ability Draft eligibility for added/removed abilities, review renames and model ownership, and decide whether the pinned gameplay patch has changed. Only then update the lock and run `npm run data:game:build` or the explicit `npm run data:game:refresh` command.

Scheduled monitoring becomes active only after this workflow is merged into the repository's default branch. Running it from a feature branch is supported through `workflow_dispatch`.

## Inputs

- resources/data/source/game-data.lock.json — manually verified gameplay patch and immutable upstream repository/revision.
- resources/data/source/game-data.aliases.json — explicit old-ID to new-ID mappings used only for rename detection.
- resources/data/source/ability_tags.seed.json — migrated functional profile curation.
- resources/data/source/hero_meta.seed.json — migrated hero-model profile curation.
- resources/data/source/special_interactions.seed.json — independently reviewed exceptional interactions; initially empty.

## Generated outputs

The builder writes the following artifacts to resources/data/current:

- catalog.json — normalized hero/ability identity catalogue, model ownership, review state and opaque source fingerprints.
- ability_profiles.json — one unified record for every catalogue ability. Each record joins source identity, owner models, Ability Draft availability state, profile provenance/review state and functional tags/relationships.
- hero_profiles.json — one unified record for every model, joining Valve identity/chassis data with the migrated innate/talent tags and review provenance.
- special_interactions.json — explicit special-interaction registry.
- patch_changes.json — additions, removals, explicit renames, changed ability source fingerprints, and field-level numeric/semantic hero changes against the previous snapshot.
- manifest.json — gameplay patch/source identity, raw upstream hashes, profile coverage, runtime activation state, and hashes for every artifact.

Never hand-edit generated files under resources/data/current.

## Interpretation rules

1. Presence in Dotaconstants or hero_abilities.json does not prove that an ability is draftable in Ability Draft. Every catalogue ability gets a profile row, but `abilityDraftAvailability: unknown` remains the default until separately verified. Profile existence is not an eligibility signal.
2. Profiles carried forward from migrated seeds use `review.status: migrated_unverified`. This records historic curation provenance, not validation against the currently pinned gameplay patch. New records use `review.status: unreviewed`. A profile may become `reviewed` only with an explicit gameplay patch and evidence review.
3. Missing tags, mechanics, or special interactions mean unknown, never no interaction. Functional tags are checked against the closed vocabulary copied from the seed's ability/hero vocabulary lists.
4. Ability source fingerprints are SHA-256 hashes of upstream records. A changed fingerprint means inspect the ability; it does not publish raw numeric effects as runtime facts or decide whether a draft synergy exists.
5. Hero numeric changes are reported field-by-field. They update only the shadow model profile; runtime role scoring is not changed in this stage.
6. Renames are recognized only through explicit aliases. No fuzzy rename guesses are made.
7. New hero profiles contain source-derived chassis fields only. Innate tags, role verdicts and model adaptations remain empty until reviewed.
8. The 14 migrated Invoker/Kez Ability Draft variants that are absent from ordinary hero_abilities arrays are retained via the union with migrated profile IDs. They must not be pruned as stale abilities.

## Unified profile contract (schema version 2)

`catalog.json` remains the source-identity and patch-diff ledger. The two profile artifacts are self-contained lookup records that join that identity to the curated knowledge model:

- Ability profiles include stable ability ID, display/image metadata, owner models, source fingerprint/status, `abilityDraftAvailability`, review provenance and the functional `profile` fields (`tags`, `requires`, `combos`, `viaUpgrade`, `with`, and role verdicts where present).
- Hero profiles include stable hero ID, Valve ID/token/display name, attack type/primary attribute/roles/aliases, source fingerprint, review provenance and the `model` fields (base attributes/growth/chassis values plus curated hero tags and role verdicts).
- `review.status` is `migrated_unverified`, `unreviewed`, or `reviewed`. The first two statuses carry `confidence: unverified` and `reviewedPatch: null`. A future verified status must identify the patch and confidence.
- All 812 catalogue abilities have a profile row. This is profile-index coverage, not Ability Draft availability coverage. Migrated and unreviewed counts are separately written to the manifest.
- Validation checks complete one-to-one profile coverage, stable catalog identity joins, closed tag vocabularies, role-position ranges, ability/model/tag references, conditional relationships and upgrade gates.

## Bex & Bogg roster onboarding (Stage 3.27a)

The pinned 7.42a catalogue already includes Bex (Valve hero ID 150). Stage 3.27a adds only the source-derived hero chassis metadata needed by the existing runtime model parser:

- `resources/data/source/hero_meta.runtime_additions.json` is a separate runtime-only input to `npm run data:ability-tags`.
- The runtime generator merges this input into `resources/data/hero_meta.json` after loading the historical `hero_meta.seed.json`.
- Bex must not be copied into the migrated seed. The shadow game-data builder reads only the migrated seed when assigning profile provenance; keeping Bex separate preserves `hero_profiles.review.status: unreviewed`.
- The Bex runtime model uses the pinned catalogue chassis values (`Ranged`, primary `int`, 20/18/26 base attributes, 2.4/2.2/3.6 attribute growth, 600 attack range, 1.7 attack rate, 900 projectile speed, 295 movement speed, -1 base armor, 200 base health, 75 base mana, and 21–25 base attack). Its runtime `tags` array is empty.
- The runtime-only input is not an evidence review. It does not assign innate tags, role verdicts, mechanical facts, or a Dota patch review state.

Valve's [Bex & Bogg hero page](https://www.dota2.com/bex) identifies the core kit and named additional abilities. The catalogue's eight Bex-owned ability identifiers are classified for inventory purposes as follows:

| Slot / relationship | Catalogue ability ID | Display name | Stage 3.27a treatment |
|---|---|---|---|
| Q | `bex_cosmic_horrors` | Cosmic Horrors | Base ability; no functional tags |
| W | `bex_eldritch_grasp` | Eldritch Grasp | Base ability; no functional tags |
| E | `bex_shriek` | Shriek of Shuggoth | Base ability; no functional tags |
| R | `bex_howling_mass` | The Howling Mass | Base ability; no functional tags |
| Innate | `bex_madness` | Mouth of Madness | Model-bound ability; no hero tag is inferred |
| R child ability | `bex_engorge` | Engorge | R-associated ability; not promoted as a separate base slot |
| Scepter ability | `bex_tendril` | Tendril from Beyond | Upgrade-associated catalogue record; Ability Draft availability remains unknown |
| Helper ability | `bex_shriek_stop` | Stop Shriek | Channel/helper ability, not a Q/W/E/R slot or draft pick |

The helper classification for `Stop Shriek` is based on the [Bex & Bogg ability catalogue](https://liquipedia.net/dota2/Bex_%26_Bogg); the public catalogue entry is not treated as Ability Draft evidence. The Scepter association for Tendril from Beyond likewise does not establish that it can be drafted or granted in Ability Draft.

All eight Bex ability profiles remain `abilityDraftAvailability: "unknown"`, `review.status: "unreviewed"`, and `profile.tags: []`. The Bex hero profile also remains `review.status: "unreviewed"` with `model.tags: []`. Neither hero-page inclusion nor ordinary-game availability establishes Ability Draft eligibility. Do not infer eligibility, functional tags, mechanical facts, role verdicts, or upgrade grants from ability names or catalogue presence.

Stage 3.27a deliberately does not add Bex abilities to `resources/data/ability_tags.json` or `resources/model/class_names.json`. The runtime ability-tag catalogue therefore stays at 513 entries and the image classifier remains at 528 labels. This roster metadata change does not make Bex abilities recognizable by the ML model; image capture, Ability Draft eligibility review, and model training are deferred to a separate Stage 3.27b.

## Bex Ability Draft database and capture readiness (Stage 3.27b)

The source-controlled `resources/data/source/hero_database.runtime_additions.json` adds Bex and only the four reported Q/W/E/R abilities to the runtime SQLite database:

| Slot | Ability ID | DB order | Ultimate |
|---|---|---:|---|
| Q | `bex_cosmic_horrors` | 1 | no |
| W | `bex_eldritch_grasp` | 2 | no |
| E | `bex_shriek` | 3 | no |
| R | `bex_howling_mass` | 0 | yes |

The Valve catalogue establishes the hero and ability identities/slot labels. A December 10, 2026 community Ability Draft update reports that Bex & Bogg and its abilities can be drafted. The DB manifest records this as `community_reported`, not client-verified availability. It deliberately omits Mouth of Madness (innate), Engorge (R child), Tendril from Beyond (Scepter ability), and Stop Shriek (helper/channel ability) as ordinary draftable DB slots. The four DB rows start with null empirical statistics and null Windrun IDs; neither gameplay statistics nor synergies are fabricated.

The database service applies the manifest idempotently to both newly bundled and existing `userData` databases. The Windrun scrape reapplies the same owner/slot metadata and includes the four names in its keep-set before pruning, while preserving any real Windrun statistics already present. The ordinary scraper therefore cannot silently delete the Bex records when its current statistics feed does not include them.

Once the user runs the normal scraper, the four abilities appear in the existing model-gap export with their Bex owner and Q/W/E/R slot metadata. Capture through `training/gather_missing_data.py` in ability mode with `--gaps-file <model-gaps.json> --heroes bex --samples-per-target 5 --game-patch 7.42a --session-id <match-id>`. Repeat in at least three distinct Ability Draft games, reusing one output directory and using the actual unique match/session ID for every game. Confirm the 12-hero order on each frame. Five unique crops per QWER ability per session are required because the dataset splitter assigns a whole game to a single split; this guarantees at least five held-out test crops per new class when three sessions are prepared. Exact duplicate crops across sessions are rejected rather than leaking between splits.

The FP16 training gate additionally requires every newly introduced class to have at least five held-out test crops and at least 90% per-class recall, as well as a fine-tuned MobileNetV2 top block (`fine_tune=true` in the retrain workflow). The current `class_names.json` and ONNX model are not changed by the DB onboarding: they remain at 528 labels until authentic Bex ability captures are collected, the dataset is prepared, fine-tuning runs, and the full model gate passes.

Hero-model tiles are a separate NCC template corpus under `userData/model-tiles/<hero>/`, not classifier classes. Capture them with `training/gather_missing_data.py --mode models --heroes bex --sets 24 --models-export-dir <userData>/model-tiles --game-patch 7.42a --session-id <match-id>` while Bex is visible among the 12 pool models. Confirm the 12-hero order for every frame and capture across real games/positions until the collector records 24 unique tiles. It writes directly into `userData/model-tiles/bex/` and keeps a `.capture-manifest.jsonl`. No synthetic tiles are generated or shipped; the matcher reads authentic Bex templates from the existing user-data directory.

## Baseline and limitations

The first successful build creates a baseline and cannot claim a before/after patch comparison. Subsequent builds compare against the previous catalog. Preserve patch_changes.json as the review checklist for every update. A source-record change is not automatically a semantic gameplay change, and a semantic change is not automatically a new interaction rule.

This stage intentionally does not parse patch-note prose into executable mechanics; infer BKB, dispel, damage or debuff facts from names/descriptions; assign unreviewed abilities a role/synergy verdict; replace the live tag/hero loaders; import Windrun win rates into the game catalogue; or remove legacy mechanics/shadow-comparison code.

## Acceptance boundary

Stages 3.14–3.15 are complete when pinned-source fetch, normalization, patch diffing, full profile coverage, schema/reference/provenance validation, stable artifact hashes and offline checks pass. Runtime activation, current-patch tag re-review, empirical-statistics versioning and legacy-engine migration remain separate stages.