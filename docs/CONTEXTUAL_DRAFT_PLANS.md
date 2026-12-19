# Contextual draft-plan inference

## Goal

Recommend coherent Ability Draft directions from the current player's already-drafted abilities, selected hero model, and the remaining pool. The system should not require a hand-written record for every ability pair or triplet.

## Composition model

Mechanical records describe reusable facts:
- what an ability creates (controlled summon, creep, illusion, clone, ward, etc.);
- which unit classes receive an effect;
- what the effect provides (movement speed, attack speed, critical strike, damage, lifesteal, etc.);
- trigger, Ability Draft availability, model/ability prerequisites, upgrade gates, patch and evidence.

The draft-plan engine composes these facts at scan time. A buff targeting controlled summons can match any pool ability that creates an eligible controlled summon. A hero-model innate contributes another effect source when that model is selected. Multiple sources are merged into one build-plan hint.

Named Windrun pairs remain a separate statistical signal. Mechanically verified matches may enter the synergy-priority lane; broad-tag hypotheses remain visible with lower confidence and do not receive a score boost.

## Confidence

- `verified`: recipient and created-unit classes match explicit typed mechanics.
- `possible`: broad tags suggest a summon, but the exact unit class or control ownership is not yet encoded.
- `inferred`: a broad role tag suggests an adjacent build direction, not a confirmed direct interaction.

Unknown information is not treated as false, and tag-only hypotheses are never described as verified interactions.

## Example

If the player drafted Lycan's Shapeshift, a pool ability that creates controlled Treants can match its movement-speed and critical-strike recipient facts. If the selected model is Beastmaster, Inner Beast contributes attack speed to the same controlled-unit plan. The engine discovers this composition from the shared recipient type; it does not contain a special Lycan + Furion + Beastmaster pair record.

Shapeshift's slow-immunity wording is kept separate from the movement/critical-strike effects applied to controlled units; the engine does not assume that every rider on Lycan himself is inherited by summons.

The first implementation covers this compositional path and a lower-confidence right-click carry hint from hero attack effects plus broad steroid-tag candidates. It is a foundation, not complete coverage of the ability pool.

## Community research pipeline

Reddit, replays, videos and community spreadsheets are discovery sources, not automatic gameplay truth. A future ingestion stage should extract proposed facts with source URL, date, patch, Ability Draft mode scope, reproducibility and confidence. The proposed facts should be checked against current game data or reproducible matches before being promoted to verified mechanics. Stale or contradictory reports should remain visible as research leads or be marked for retest.

This separation lets the runtime infer new combinations from a growing mechanical knowledge base without adding pair-specific code for every discovery.

## Reddit report intake

Community observations are stored separately from `mechanic_facts.json` in
[`resources/research/community_mechanic_reports.json`](../resources/research/community_mechanic_reports.json).
Each claim retains its Reddit permalink, post date, optional Match ID, confidence and uncertainty.
A missing patch is represented as `null`; it must not be inferred from the post date.

New claims enter as `needs_reproduction`. They do not feed the runtime matcher or scoring.
After a controlled reproduction, add or update a canonical mechanical fact with the reproduction
evidence and explicit patch scope. A community report alone is never sufficient to mark a fact
`verified`. Conflicting or unrepeatable claims remain research leads or are marked rejected/stale.

Run `npm run data:mechanic-facts:community-check` to validate and summarize the intake queue.

Reproduction status is gated: a claim cannot move to `reproduced` without a patch, a reproduction method and a reference to the replay/test artifact. Community reports still require a separately reviewed canonical fact before runtime use.

Entity crosswalks are attached to each research claim as `entityRefs`. Mapped keys are
checked against the current `hero_meta.json`, `ability_tags.json` or ability-owned
`mechanic_facts.json` catalog. Unknown innate/facet names and broad ability groups remain
explicitly unresolved; they must not be assigned a guessed internal name.
