# Canonical mechanics migration strategy — 7.42a

**Status:** Scope correction and migration plan  
**Baseline:** feature/innate-hero-synergy, 2026-12-15  
**Purpose:** Ensure canonical migration covers all gameplay-relevant mechanics and legacy rule families, not only Sticky Napalm and Liquid Frost.

## Scope correction

Sticky Napalm and Liquid Frost are representative vertical slices used to test whether the canonical model can preserve complex event-driven behavior. They are **not** the complete scope of Phase 3.5, nor should migration be organized as a sequence of isolated ability-specific patches.

The goal is to represent gameplay-relevant mechanics as reusable, evidence-backed facts and typed relationships. A specific ability can emit or consume many facts; facts can be reused across multiple combinations. The canonical model must describe the full set of relevant interactions in Ability Draft, while the implementation and research work may be delivered incrementally by mechanic family.

## Coverage dimensions: audit before migration

Every existing rule and every researched ability should be assessed against these dimensions. Applicability may be marked not applicable; absence of evidence must be unknown, never silently false.

- **Event and trigger:** cast/start/complete/interruption, attack start/landed/on-hit, projectile lifecycle, damage dealt/received/tick, status applied/refreshed/removed, heal/shield, channel, death, unit creation/destruction, resource and cooldown changes, area entry/exit, vision/reveal.
- **Effect semantics:** damage types and delivery, healing/sustain, control statuses, buffs/debuffs, protection/immunity, movement/displacement, attack/cast properties, resource/cooldown changes, vision, area/objective effects, transformation and granted abilities.
- **Attribution:** ability owner vs hero owner vs controlled unit vs item vs reflected/redirected event; target and recipient ownership; team-relative targeting.
- **Unit eligibility:** hero, normal/strong illusion, clone, summon, creep, familiar, ward, building, neutral, projectile; explicit control/owner semantics.
- **Conditions and gates:** exact status/modifier, stacks, health/resource thresholds, same-player companion pick, model-bound innate, talent, Shard/Scepter, level, mode, inventory or unlock state.
- **Numerical behavior:** type, magnitude, scaling, interval, duration, stack cap, refresh/overwrite behavior, radius/range, cooldown/charge operations and units.
- **Exceptions and conflicts:** HP removal, reflection, item source, immunity, dispel class, target exclusions, non-stacking, override, reset exclusions, invalid target classes, source spell exclusions.
- **Patch and mode:** patch/build evidence, Ability Draft availability, variant differences, patch validity range.
- **Evidence:** source, review date, reviewer/reproduction state, confidence, and explicit negative evidence where applicable.

## Legacy rule families in migration scope

The migration inventory is not limited to reactive damage rules. It includes:

1. **Ability-to-ability event rules** — all entries in ABILITY_INTERACTION_RULES, with their source events, listeners, attribution filters, companion ability requirements, upgrades and exceptions.
2. **Hero-model innate rules and Ability Draft adaptations** — all active INNATE_RULES selector forms: exact names, tag selectors, exclusions, mechanic selectors, copy sources, trigger filters, model ownership, granted-by-ability gates, and conditional explanations. Tag selectors remain discovery hints unless the underlying mechanic is independently verified.
3. **Draft plan families** — every DraftPlanKind, including exact status follow-up/counter, controlled-unit plans, attack-carry heuristics, summon leads and upgrade-only plans. Their confidence and unknown-state semantics must be compared.
4. **Ability facts and effect profiles** — all curated INNATE_ABILITY_MECHANICS records and broader ability effects; incomplete records must be marked partial and never interpreted as complete dossiers.
5. **Shared Dota mechanics** — stacking/refresh, dispel/immunity, damage attribution, illusion/clone/summon eligibility, aura recipients, cooldown/resource interactions, target restrictions and ability-grant dependencies. These cross-cutting rules should be modeled once and reused.
6. **Mode and patch gates** — Ability Draft-specific unlocks, unavailable variants, and patch-dependent behaviors.

## Incremental delivery strategy

### Gate A — inventory and taxonomy
Produce machine-readable or table-based inventories for each legacy rule family. For every rule, identify its mechanic dimensions, existing canonical representation, missing fields, evidence needs and parity fixture. No rule is marked covered based solely on matching a candidate name.

### Gate B — reusable canonical primitives
Extend typed event/effect/selector/condition/relationship vocabulary only when the inventory identifies a real semantic gap. Prefer shared primitives over ability-specific fields. Keep source attribution, recipient selectors, numerical behavior, exclusions, and gates first-class.

### Gate C — family adapters and parity fixtures
Migrate by family (for example reactive damage, status application/follow-up, cleanse/counter, controlled-unit recipients, attack/on-hit effects, cooldown/resource effects, innate/model adaptations), not by two named spells alone. Every migrated rule gets:
- at least one supported positive fixture;
- negative fixtures for each important exclusion/gate;
- tests for missing/unknown input (fail closed or return conditional according to explicit policy);
- a comparison of candidate, conditions, confidence, explanation, and evidence against legacy behavior.

Sticky Napalm and Liquid Frost remain high-value examples in the reactive-damage family because they exercise source attribution, exact target status, exclusions, companion-pick ownership, and upgrade gating. Additional reactive rules must be included in the family inventory and migration.

### Gate D — source-data coverage
Populate facts only from reviewed evidence. Track per-family coverage as complete, partial, unknown, or explicitly absent. Do not assign default event-property flags, damage type, ownership, or current patch where the source does not establish them.

### Gate E — shadow evaluation
Run canonical reasoning alongside the legacy engines without affecting scoring or overlay. Review false positives, missed matches, confidence differences and explanations on fixture corpora and representative drafts. Benchmark scan-time p50/p95.

### Gate F — activation
Only after parity and coverage criteria pass for a defined release scope may a canonical family influence UI or ranking. Legacy fallback remains for unmigrated families until their parity gate is met.

## Definition of done for a mechanic family

- All production rules in the family are inventoried.
- The canonical representation preserves meaningful trigger, effect, target, attribution, conditions, numeric semantics, exceptions, patch/mode and evidence.
- Positive, negative, unknown-state, ownership and upgrade-gate fixtures are present where applicable.
- Legacy/canonical side-by-side comparison includes candidate identity **and** explanation, conditions, confidence and evidence.
- Known unsupported behavior is explicit and visible in coverage reporting.
- No inferred fact is presented as verified; no partial family is silently treated as full parity.
- Runtime activation remains behind the shadow/parity gate.

## Immediate next work

The next implementation step is a broad inventory of all ABILITY_INTERACTION_RULES and active INNATE_RULES, classified by the dimensions above. Then close shared semantic gaps and migrate the highest-impact mechanic families. Sticky Napalm and Liquid Frost should be included as fixtures within that inventory, not treated as the entire target.


### Stage 3.24 — resource, grant, and cooldown matcher slice

The Phase 2 matcher now has typed resource provider/consumer, ability-grant, and cooldown-reset edges. Resource actions are explicit rather than inferred from the resource name, and all three relationship families require confirmed same-player ownership. Cooldown reset targets are exact and are vetoed by explicit target-side reset exclusions. The current Doom Devour exclusion is preserved; no positive Rearm reset fact is claimed where the legacy registry has not encoded one. These changes remain shadow-only pending broader source coverage and parity.
