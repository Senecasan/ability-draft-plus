---
name: ml-and-data-pipeline
description: >-
  Guides Dota 2 patch updates, Windrun/Liquipedia scraping, community ability/hero tag sync
  (ability_tags.json and hero_meta.json), FP16 ONNX model retraining via training/train.py,
  and Twitch dotaconstants catalog builds. Use when updating game data, tags, or ML models.
---

# ML & Game-Data Pipeline Skill

End-to-end procedure for keeping Windrun stats, community tags, ML vision weights, and Twitch Dota text catalogs synchronized after Dota 2 patches.

## 1. Windrun Stats & Seed Database
- **Production scraper**: `src/core/scraper/orchestrator.ts` runs 3 phases against `api.windrun.io/api/v2/` (public, no auth):
  1. Static heroes/abilities, stats (`/abilities`, `/ability-high-skill`, `/heroes`), and `/ability-shifts` (approved for use by Windrun maintainer Noxville; non-fatal if unavailable; parser stops at game start so no per-minute/lane stats exist).
  2. `/ability-pairs` -> `AbilitySynergies` & `HeroAbilitySynergies`.
  3. `/ability-triplets` -> `AbilityTriplets` & `HeroAbilityTriplets`.
- **Player & match endpoint quirks**: `/players/{id32}/stats` `spellStats` (keyed by Valve ability ID) is capped at top 200 by games (no `total` field) and `heroStats` lacks `avgPickPosition`; `/players/{id32}/matches?page=N` returns 30/page; `/matches/{id}` contains full 50-pick draft order (models as negative IDs) + `ignoredSpells`.
- **Slot overrides & AD board rules**: `src/core/scraper/slot-metadata-overrides.ts` fixes passive/reworked ability `ability_order` (`0`=Ult, `1-3`=Q/W/E) after Windrun + Liquipedia enrichment. Every board slot has 1 ability except Jakiro E (`liquid_fire`/`liquid_ice`), Troll W (`whirling_axes_melee`/`_ranged`), and Invoker/Kez random pools (Invoker ult comes from a hero outside the lobby). Legitimately missing slots: `arc_warden`, `meepo`, `ogre_magi`, `rubick`, `morphling` (no Ult); `crystal_maiden`, `morphling` (no E). Anything else with 2+ abilities/slot or `NULL ability_order` is a data bug for `SLOT_METADATA_OVERRIDES`. Note hero naming: `zeus` (npc `zuus`) is the sole alias among 127 heroes.
- **Seed DB maintenance**: Always audit `resources/dota_ad_data.db` via:
  ```bash
  node .agents/skills/quality-and-release/scripts/audit-seed-data.mjs
  ```
  Ensure new seed DBs have populated `*_shift` columns, `windrun_id`, applied `SLOT_METADATA_OVERRIDES`, and **zero** user/dev `Metadata` preference keys.

## 2. Community Tags (`ability_tags.json` & `hero_meta.json`)
- **NEVER hand-edit** `resources/data/ability_tags.json` or `resources/data/hero_meta.json`. Run `npm run data:ability-tags` / `npm run data:ability-tags:check`; the baseline snapshots and explicit overrides live under `resources/data/source/`. This first migration preserves existing output but does not yet reproduce the original dotaconstants/heuristics/Liquipedia/LLM layers; see `docs/DATA_GENERATOR_RECOVERY.md`.
- **Tag Lab sync loop (not yet restored locally)**: The original workflow referenced `../tiarinhino.com/TAGS-WORKFLOW.md` and the unavailable sibling `../ad_data_gather_script` (`import_site_export.py` -> `build_ability_tags.py assemble` -> `export_site_catalog.py`). Do not claim this local generator synchronizes the live website.
- For reviewed damage profiles, edit only `resources/data/ability_damage_overrides.json` and run `npm run data:damage-profiles` after `npm run data:ability-tags`; pin the dotaconstants revision in that manifest. Use `npm run data:damage-profiles:check` to verify generated output. Damage entries use paired `{ type, mechanism }` components (not independent type/mechanism lists), so mixed abilities cannot imply nonexistent cross-combinations.
- **Tag curation & Round-5 rulings**: Keep a tag only when the voiced advice ("covers your missing X") is genuinely accurate. `melee_only`/`ranged_only` apply ONLY to truly inert abilities (cleave works on ranged models in current AD). `good_deny` combos are curated-only; `reposition` applies to Nightmare (not Black Hole/Bushwhack/Tornado); short knockbacks = `knockback`; Shard/Scepter effects tag at full value with `viaUpgrade`; debuff immunity = dispel; `spell_steroid` is an own-pick complement boost (`docs/proposals/community-tags-round5.md`); `pick_asap` is visual-only.
- Whenever adding tags to the vocabulary:
  1. Update `TAG_VOCABULARY` (and `MECHANICAL_TAGS` if mechanical) or `HERO_TAG_VOCABULARY` in `src/core/domain/ability-tags.ts` in lockstep with `scripts/generate-ability-tag-data.mjs` and its domain-vocabulary check.
  2. Update `docs/ROLE_SUGGESTIONS.md` and scoring/tooltip logic (`role-scoring.ts`, `board-tag-profile.ts`, `scan-processor.ts`).
  3. Verify `npx vitest run tests/unit/core/domain/ability-tags.test.ts tests/unit/core/domain/board-tag-profile.test.ts tests/unit/core/domain/role-scoring.test.ts`.

## 3. ML Model Retraining (FP16 ONNX MobileNetV2)
See `docs/ML_PIPELINE.md` for full background. Key contracts:
- **Shipped files**: `resources/model/ability_classifier_fp16.onnx` + `resources/model/class_names.json` (must stay in sync; class count is dynamic at runtime).
- **Input contract**: Raw `0–255` float32 `[N, 96, 96, 3]`. Do **NOT** normalize in `src/core/ml/preprocessing.ts` — the Keras/ONNX graph normalizes internally.
- **FP16 ONLY**: Do NOT switch to INT8 quantization (collapsed accuracy twice; note `training/gate.py` comments still mention INT8 historically, while `train.py` produces FP16).
- **Always fine-tune (`--fine-tune`)**: Retrains without `--fine-tune` collapse live-crop confidence even when test-split accuracy reads 100%. Validate every model PR by A/B testing on `userData/debug/low-conf-pool` (`low-confidence-pool`) crops and confirming `"Fine-tuned top block: yes"` in `report.md`. Never give `tusk_snowball` a threshold override `>= 0.5` (it is the argmax on empty pick boxes) or add blind `ML_CLASS_THRESHOLD_OVERRIDES`.
- **Guided capture / dataset workflow**: Use docs/ML_PIPELINE.md as the operational runbook.
  1. Run the dev/unpackaged app with Dota 2 in Ability Draft. The collector uses loopback-only /capture/game and /layout routes; it must never capture the whole desktop as a fallback.
  2. Run training/install_capture_env.ps1 once (Python 3.11; Pillow only).
  3. Capture ability tiles with training/gather_missing_data.py. The operator must provide the real Dota match/session ID and confirm all 12 displayed hero positions. Reuse the same ID when continuing the same match; use a new ID only for a genuinely independent match. No mouse/keyboard automation is used.
  4. Capture hero model tiles separately (48×48 under userData/model-tiles/<hero>). Never mix these with 96×96 ability-classifier images.
  5. Prepare with training/prepare_dataset.py from the complete existing baseline. It refuses to lose any class in the shipped class_names.json, validates crop hashes/provenance, keeps each match wholly inside one split, and rejects identical normalized crops across different matches to prevent exact-pixel leakage.
  6. Review manifest.json, then use training/upload_dataset.py for datasets/dataset-vN.zip. The uploader uses the AWS CLI credential chain, verifies remote size + SHA-256 metadata, and requires typing UPLOAD (or the explicit --confirm-upload flag for non-interactive use).
  7. Training is a separate, explicit action. Do not dispatch train-model.yml until the archive has been reviewed and the workflow's PR/version behavior is made compatible with release policy. Do not allow an automatic npm version minor bump; package.json version changes are reserved for official releases.
  8. Review report.md, fine-tuned top-block result, worst per-class recall, confusion matrix, low-confidence crops, and the actual FP16 ONNX regression gate before any model PR is considered.
  9. Bex abilities marked needs_retest or based only on community reports are not verified classifier classes. A --targets-file manifest must use Valve/client evidence and verificationStatus: verified; never create synthetic class images.
  10. The diagnostic cycle and Tag Lab site import/export still depend on sibling tooling and are not replaced by this guided image collector.

## 4. Twitch Dota Catalog (`twitch/catalog/`)
After Dota patches adding/renaming abilities or heroes:
1. Run `cd twitch/catalog && npm run build && npm test`.
2. Any legitimately unpickable/special entries causing coverage test failures must be documented in `twitch/catalog/allowed-missing.json` with a reason.
3. Publish hashed `catalog-<hash>.json` (immutable, `max-age=31536000`) and `catalog-manifest.json` (`max-age=0,must-revalidate`) with CORS `*` to `abilitydraftplus.com` (`public/data/twitch/`).
