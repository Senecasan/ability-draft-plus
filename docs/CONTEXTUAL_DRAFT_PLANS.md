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
`mechanic_facts.json` catalog. Unknown hero-innate names and broad ability groups remain
explicitly unresolved; they must not be assigned a guessed internal name. Historical facet labels use the
separate `legacy_facet` type and are retained as stale, unmappable records only. The community audit
prints unresolved labels grouped by entity type, including repeated-reference counts, so the
remaining crosswalk work can be prioritized without guessing.

## Reproduction plans and dependency crosswalk

Every Reddit claim now carries a controlled reproduction plan with at least two comparison
cases and an explicit observation target. Plans distinguish missing prerequisites, model-owned
innates, ability-owned effects, and UI-only scaling claims.

A community claim may link to an unresolved canonical dependency only through
`dependencyAuditLinks`. The relation must state whether the match is direct, same-hero context,
or another related mechanic, and the audit command verifies that each link still exists in the
dependency audit. A same-hero link is not evidence that the two reported mechanics are the same.
The Slardar note is intentionally classified as same-hero context: the canonical dependency
concerns Slithereen Crush and Corrosive Haze, while the Reddit report concerns innate scaling
with drafted ultimates.

The Venomancer/Fiend's Grip report retains Match ID `8588700876`. Its reproduction plan checks
the Scepter-created channeling illusions as a possible explanation, not an accepted fact.

## Expanded community research and test environments

Community claims now record their observed test environment explicitly:
`ability_draft_match`, `demo_mode`, `custom_lobby` or `unknown`.
Demo-mode observations are not treated as Ability Draft match evidence.

The intake includes historical reports that use retired facet terminology, innate availability in Ability Draft,
and Largo Shard buff-transfer behavior. Facet-dependent reports are marked `stale` and kept only as
historical source material; they cannot support a current draft plan. The remaining Largo buff-transfer
reports are marked `demo_mode` because the author described tests with Largo and Lotus Orb. Those
non-facet observations still require Ability Draft reproduction before they can support a draft plan.

The December 10, 2026 Reddit patch-summary thread is retained as a separate patch-regression
research entry. It reports fixes involving Chen Zealot, Jakiro Liquid Fire, Luna Moon Glaives,
Anti-Mage Counterspell Shard, Huskar Nothl Projection, Visage Silent as the Grave, Largo Encore
with Grimstroke Dark Portrait, and Broodmother web movement speed. The source does not identify
the exact patch id; these remain community-sourced, unknown-environment regression candidates and
must not be treated as official patch notes or verified facts.

A November 30, 2026 Reddit discussion from r/DotA2 is retained because it describes an
Ability Draft recursion case involving Luna Moon Glaives and Faceless Void Time Lock, plus reports
that secondary hits from Moon Glaives and Gyrocopter Flak Cannon trigger on-hit effects. The
discussion is not a reproduced test. Moon Glaives has been mapped to the existing
`luna_moon_glaive` key in `ability_tags.json` (the internal key is singular even though the displayed
ability name is plural); the recursion/on-hit claims remain `needs_reproduction`.

A separate November 30, 2026 r/Abilitydraft report records claimed interactions between Death
Prophet's Witchcraft innate and drafted attack-effect abilities, naming Moon Glaives, Anchor Smash,
God's Rebuke, Jingu Mastery, Starbreaker, Frost Arrows and Impetus. Witchcraft now maps to a separate
patch-reviewed hero-owned fact, `death_prophet_witchcraft`, sourced from Valve's 7.42 gameplay notes.
That fact records the base attack-triggered ghost, its damage and return heal; its Ability Draft
availability remains unknown and it does not verify the Reddit-reported drafted-ability interactions.
The December 10 community report's Nothl Projection reference maps to `dazzle_nothl_projection`.
The DP report's environment and exact client patch remain unknown; its interaction claims still
require per-attack/per-secondary-hit reproduction.


## Additional hero-owned innate research

Earthshaker's current `Slugger` innate and Skywrath Mage's `Shield of the Scion` are now
represented as separate hero-owned mechanic facts. Slugger records the on-death projectile and
magical damage to enemies along its path. Shield of the Scion records a barrier stack for each
qualifying magical ability-damage instance against an enemy hero, plus the 7.42 Intelligence-per-stack
change and 10-second duration. Both facts set Ability Draft availability to `unknown`; the community
claims about innate availability/granting remain `needs_reproduction` and do not establish draft
behavior. The Earthshaker and Skywrath community crosswalk labels now resolve to these canonical
hero-owned facts rather than guessed ability-tag keys.


Chen's Zealot and Visage's Silent as the Grave are now represented as hero-owned facts against the
7.42a dataset snapshot. Chen's Zealot is split into its controlled-creep passive bonuses and the
Anointed Zealot lifecycle; its active resurrection details remain descriptive where the current
event schema cannot represent the exact state transition. Silent as the Grave records the
movement-speed and flying-movement effects for Visage and his Familiars. It explicitly distinguishes
flying movement from flying vision, and keeps the post-flight attack-damage transition descriptive
until a status-specific trigger can be represented. Both innates retain unknown Ability Draft
availability. The Chen Zealot and Visage Silent as the Grave community entity references now map to
these canonical hero-owned facts, while the related Reddit bug reports remain
`needs_reproduction` and do not establish Ability Draft behavior.
