# Patch-aware Game Data Pipeline

## Purpose

Stage 3.14 creates a versioned, reviewable snapshot of the Dota game catalogue without changing the live recommendation path. The current runtime continues to load the existing ability_tags.json and hero_meta.json files. Data under resources/data/current is a shadow snapshot until a later migration stage.

The pipeline separates three kinds of information:

- Catalogue data identifies heroes and abilities in the pinned Dotaconstants revision.
- Functional profiles preserve migrated, curated tags and relationships from the current seed files. The builder does not infer semantic tags from descriptions or numbers.
- Special interactions remain a small, explicit registry. Similar tags do not establish an exact interaction.

Windrun remains the empirical statistics source. It is not treated as an authority for game catalogues, Ability Draft eligibility, or exact mechanics.

## Commands

- npm run data:game:build — build from the immutable Dotaconstants revision pinned in the lock file.
- npm run data:game:refresh — resolve the latest Dotaconstants master commit, validate it, pin the revision and rebuild.
- npm run data:game:check — offline schema, reference, source-pin and artifact-hash checks.

Before updating the gameplay patch, review Valve's official gameplay patch notes and update both gamePatch and patchNotes in resources/data/source/game-data.lock.json. Then run the normal build command. Do not infer the gameplay patch from a Dotaconstants commit date, app version, client build, or Windrun's latest patch value. Refreshing Dotaconstants updates only its own source revision.

## Inputs

- resources/data/source/game-data.lock.json — manually verified gameplay patch and immutable upstream repository/revision.
- resources/data/source/game-data.aliases.json — explicit old-ID to new-ID mappings used only for rename detection.
- resources/data/source/ability_tags.seed.json — migrated functional profile curation.
- resources/data/source/hero_meta.seed.json — migrated hero-model profile curation.
- resources/data/source/special_interactions.seed.json — independently reviewed exceptional interactions; initially empty.

## Generated outputs

The builder writes the following artifacts to resources/data/current:

- catalog.json — normalized hero/ability identity catalogue, model ownership, review state and opaque source fingerprints.
- ability_profiles.json — curated ability tags and reviewed relationships, kept separate from the catalogue.
- hero_profiles.json — current Dotaconstants chassis data combined with the existing curated model metadata.
- special_interactions.json — explicit special-interaction registry.
- patch_changes.json — additions, removals, explicit renames, changed ability source fingerprints, and field-level numeric/semantic hero changes against the previous snapshot.
- manifest.json — gameplay patch/source identity, raw upstream hashes, profile coverage, ONNX class-to-catalogue compatibility audit, runtime activation state, and hashes for every artifact.

Never hand-edit generated files under resources/data/current.

## Interpretation rules

1. Presence in Dotaconstants or hero_abilities.json does not prove that an ability is draftable in Ability Draft. Only an entry in the migrated profile seed is marked as having a seeded profile; other catalogue abilities remain unreviewed.
2. A profile carried forward from the migrated seed is not automatically re-verified for the current patch. Its status records provenance, not current-patch mechanical verification.
3. Missing tags, mechanics, or special interactions mean unknown, never no interaction.
4. Ability source fingerprints are SHA-256 hashes of upstream records. A changed fingerprint means inspect the ability; it does not publish raw numeric effects as runtime facts or decide whether a draft synergy exists.
5. Hero numeric changes are reported field-by-field. They update only the shadow model profile; runtime role scoring is not changed in this stage.
6. Renames are recognized only through explicit aliases. No fuzzy rename guesses are made.
7. New hero profiles contain source-derived chassis fields only. Innate tags, role verdicts and model adaptations remain empty until reviewed.
8. The 14 migrated Invoker/Kez Ability Draft variants that are absent from ordinary hero_abilities arrays are retained via the union with migrated profile IDs. They must not be pruned as stale abilities.
9. Every ONNX class name is included in the catalogue candidate set and checked by exact ID. An absent functional profile is review debt; a missing catalogue/source mapping is a build error. Owner fallback uses Valve's source hero token and the stable application ID, without guessing an ability alias.

## Baseline and limitations

The first successful build creates a baseline and cannot claim a before/after patch comparison. Subsequent builds compare against the previous catalog. Preserve patch_changes.json as the review checklist for every update. A source-record change is not automatically a semantic gameplay change, and a semantic change is not automatically a new interaction rule.

This stage intentionally does not parse patch-note prose into executable mechanics; infer BKB, dispel, damage or debuff facts from names/descriptions; assign unreviewed abilities a role/synergy verdict; replace the live tag/hero loaders; import Windrun win rates into the game catalogue; or remove legacy mechanics/shadow-comparison code.

## Acceptance boundary

Stage 3.14 is complete when pinned-source fetch, normalization, validation, patch diffing, stable normalized artifact generation and offline artifact checks pass. Runtime activation, tag re-review, statistics versioning and legacy-engine migration remain separate stages.