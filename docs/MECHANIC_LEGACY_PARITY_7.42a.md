# Legacy mechanic parity audit — 7.42a

**Baseline:** `feature/innate-hero-synergy`, 2026-12-15  
**Purpose:** Record which legacy draft-plan behaviors are reproduced by canonical facts, and which remain deliberately outside the first migration slice.

This is a **partial parity gate**, not a claim that all legacy recommendation behavior has migrated. The legacy engines remain the production source of truth until every important behavior has an explicit parity result.

**Full audit:** [LEGACY_PARITY_AUDIT_7.42a.md](LEGACY_PARITY_AUDIT_7.42a.md) enumerates all 2 pair rules, 19 innate/adaptation rules and 4 draft-plan families and marks each as partial or unsupported.

## Covered by executable parity fixtures

| Legacy behavior | Canonical representation | Parity state |
|---|---|---|
| Exact status follow-up (`statusFollowup`) | Status effect + typed `requires` / `benefits_from` relationship | Covered for exact status IDs |
| Enemy status counter (`statusCounter`) | Enemy-owned status fact + compatible ally cleanse/purge fact | Covered for explicit dispel class and target team |
| Controlled-unit plan (`controlledUnits`) | Created unit class + compatible recipient effect | Covered when legacy unit type explicitly establishes ownership |
| Axe Berserker's Call → Counter Helix | Exact `berserkers_call_taunt` status + `benefits_from` relationship; incoming-attack counter and Scepter event source retained | Covered for exact status, counter threshold, missed incoming attacks and a negative wrong-status fixture |
| Troll Warlord Whirling Axes (Melee) → Axe Counter Helix | Exact `troll_warlord_whirling_axes_blind` status + `benefits_from` relationship; blindness-caused misses advance the 7.42 counter | Covered in both matchers, with a negative wrong-status fixture |
| Enemy Lion Impale → allied Abaddon Aphotic Shield / Legion Commander Press the Attack | Strong-dispellable stun fact matched to two strong dispels targeting allies | Covered in both matchers; rejects basic Fortune's End and a wrong-team dispel target |
| Sticky Napalm reactive damage | Typed `damage_dealt` listener with owner attribution, mechanism, target team, target status, and fail-closed event exclusions | Covered by a positive fixture and source-exclusion negatives |
| Liquid Frost / Macropyre reactive damage | Typed listener plus same-player Liquid Fire requirement, target status, and Shard condition | Covered for the eligible source case, missing companion pick, and teammate-owned companion negative |

The regression suite compares normalized pair-result contracts between `evaluateAbilityInteractions` and canonical `event_reaction` matches for eligible Sticky Napalm and Liquid Frost sources, including same-player Liquid Fire, Shard, target statuses, evidence and display metadata. Flamebreak's direct+periodic source events are aggregated into one pair result, and the both-picked case checks the two-tile output. Both matchers reject unknown/true excluded source-event flags. This remains a scoped fixture set, not the exhaustive source, ownership, exception and draft-context matrix.

## Implemented vertical slice A — reactive damage-event rule adapter

`adaptAbilityInteractionRule` converts each legacy rule into one canonical listener fact per allowed source damage mechanism. The generated facts retain:

- source attribution (`ability_owner` for Sticky Napalm and Liquid Frost);
- the allowed damage mechanisms and relative target team;
- exact required target status IDs (`sticky_napalm` / `liquid_frost`);
- exact excluded source ability names when declared by the rule;
- required companion draft abilities, gated against a separate list of the same player's positively identified picks; this list remains available even when a picked ability has no mechanic dossier, and a teammate's copy does not satisfy the gate;
- upgrade requirements as explicit conditions (Liquid Frost remains Shard-conditional);
- proc damage magnitude by level, including per-stack behavior and maximum stack count where supplied.

The legacy rules do not define a proc damage type. The adapter therefore stores the numeric proc as an untyped `other` magnitude with unit `damage`; it does not invent physical, magical, or pure damage.

### Fail-closed damage-event exclusions

The rules explicitly exclude `hp_removal`, `no_reflection`, and `item_source` events. A source damage fact must explicitly record each excluded property as `false` before the canonical listener accepts it. Missing property data is **unknown**, not `false`, so the canonical matcher rejects that source rather than treating it as eligible. Controlled-unit damage is separately rejected by the `ability_owner` attribution requirement.

Picked ability identity is tracked independently of mechanic facts. The runtime adapter retains positively identified names from the accepted pick-slot snapshot, so a known Liquid Fire pick satisfies the gate even if its mechanic lookup returns no facts. Unknown/unreadable slots are not guessed, and teammate picks are never added to the self-owned list.

All 13 currently curated damage records now explicitly carry the three reviewed event flags as false and are kept under audit regression coverage. Newly introduced or unreviewed sources must still leave these flags unknown until researched. The old interaction engine remains active and must not be removed on the strength of the rule adapter alone.

## Conservative adapter refinements

- Explicit unit classes `controlled_summon`, `controlled_creep`, `familiar`, `hero_illusion`, `strong_illusion`, and `hero_clone` retain `caster_controlled` ownership when adapted. `neutral_creep` retains neutral ownership.
- Generic `illusion`, `other`, and ambiguous unit classes retain unknown ownership. The adapter does not infer control from a broad role tag.
- An exact status relationship already identifies its required status through `targetStatusId`; the adapter does not duplicate that selector as an additional status condition.
- Legacy source damage facts retain event-property values only when those values are explicitly supplied. They do not inherit `false` defaults.

## Normalized pair result contract and loss-aware innate bridge

The pair-result contract utilities `normalizeLegacyAbilityInteractionResult()` and `projectCanonicalAbilityInteractionResults()` normalize identity, source/reactor orientation, card/partner metadata, localized reason key, patch, conditions, evidence, aggregated source damage descriptors, source-event exclusions and draft/upgrade readiness. Cross-engine equality is tested for Sticky Napalm and Liquid Frost. A second Batrider fixture aggregates Flamebreak direct and periodic events, and a both-picked fixture verifies results are attached to both tiles. This closes the scoped result-contract mismatch, but not the full behavior matrix: both pair rules remain partial in the audit.

The loss-aware `buildLegacyInnateRuleBridge()` preserves all 19 current legacy innate/adaptation rules and records unsupported selector/effect semantics explicitly. Every record remains `canonicalMatcherReady: false`; the bridge is not a runtime adapter or an executable `MechanicalFact` matcher. The 19 rules therefore remain unsupported for canonical execution.

## Known parity gaps — do not remove the legacy engines

### Ability-to-ability event rules

Sticky Napalm and Liquid Frost now have typed canonical adapters and normalized pair-result contract fixtures, but full behavior parity is not complete. The normalized projector is a testable comparison/presentation adapter; it is not wired into the production UI. The 13 existing source damage records have explicit event-property coverage, but the complete source-ability, damage-mechanism, ownership, target-side, exclusion and one-/two-picked state matrix is still missing. Keep `ABILITY_INTERACTION_RULES` and `evaluateAbilityInteractions` in production until broader parity is demonstrated.

### Hero-model innates and Ability Draft adaptations

`INNATE_RULES` contains several selector forms: exact ability names, all/any tags, exclusions, mechanic selectors, copy sources, trigger filters, model ownership, granted-by-ability gates, and selector-specific conditional explanations. `buildLegacyInnateRuleBridge()` now preserves the complete payload for all 19 rules and lists explicit losses, but it does not create executable canonical facts or imply parity. A production-ready typed-effect matcher and effect representation are still missing. Do not convert a tag selector into an apparently verified mechanical fact.

### Other legacy draft-plan paths

- `attackCarry` uses role/effect heuristics that do not yet have a canonical plan family or validated utility policy.
- Tag-only summon leads are intentionally lower-confidence discovery hints. The canonical fact matcher must not convert them into verified unit-recipient evidence.
- The legacy planner suppresses upgrade-only effects when inventory is unknown. The canonical adapter retains the upgrade as a condition, so canonical output can be conditional where legacy output is absent. Treat this as a deliberate policy difference until inventory-state semantics and UI handling are agreed.
- Generic illusion records without explicit strength/ownership remain generic. Do not coerce them into hero illusions just to make a legacy model rule match.
- The production scan path still has no authoritative canonical `MechanicFactsLookup` and current-patch provider. The new listener facts are not wired into the live score/ranking/overlay path.

## Exit criteria for full parity

1. A fixture for every production rule in `ABILITY_INTERACTION_RULES`, including positive and negative source-event cases and every excluded source property.
2. A fixture for every active `INNATE_RULES` entry, preserving scope, model ownership, exact selectors, dependencies, and exclusions.
3. Parity coverage for `attackCarry`, tag-only inferred leads, and every `DraftPlanKind`.
4. An explicit decision and tests for upgrade/conditional semantics and same-player ownership gates.
5. Side-by-side diff of candidate identity, conditions, confidence, explanation, and evidence; candidate equality alone is insufficient.
6. Source-event flags and required ability facts are populated only from reviewed data, never guessed defaults.
7. No canonical-only result is allowed to change scoring or overlay ranking until the remaining differences are reviewed.

## Test command

```bash
npm test -- tests/unit/core/domain/legacy-mechanic-parity.test.ts tests/unit/core/domain/ability-interaction-fact-adapter.test.ts tests/unit/core/domain/legacy-mechanic-adapter.damage-properties.test.ts
```


## Expanded migration scope

Sticky Napalm and Liquid Frost remain representative fixtures in the reactive-damage family, not the boundary of the migration. The broader inventory now covers every current `ABILITY_INTERACTION_RULES` entry, every `INNATE_RULES` entry, all current `INNATE_ABILITY_MECHANICS` fact records, and the four legacy `DraftPlanKind` families.

See [Mechanic migration inventory](MECHANIC_MIGRATION_INVENTORY_7.42a.md) for the current registry snapshot, missing fact families, missing source-event fields, and prioritized migration order. See [Canonical mechanics migration strategy](CANONICAL_MECHANICS_MIGRATION_STRATEGY_7.42a.md) for the coverage dimensions and family-level exit criteria.


## Implemented vertical slice B — real status relationship and event-counter semantics

The first two production-data status relationships both feed Axe's `Counter Helix`:

- `Berserker's Call` produces the exact enemy debuff `berserkers_call_taunt`; taunted enemies are forced to attack Axe.
- Troll Warlord's `Whirling Axes (Melee)` produces the exact enemy debuff `troll_warlord_whirling_axes_blind`.
- `Counter Helix` has explicit `benefits` relationships to both exact statuses, with enemy/debuff polarity. Blinded enemies contribute only when their attacks are directed at Axe and miss because of blindness.
- Its damage output remains a separate `damage_dealt` event (pure damage, conditional proc).
- A typed `eventCounters` structure records the level thresholds (7/6/5/4), the incoming attack source attributed to the taunted target, the exact 7.42 miss causes that still count (evasion, blind, uphill disadvantage), and the Scepter-gated `ability_owner` attack source that contributes to the same counter.

The legacy and canonical parity tests use the real curated facts from `INNATE_ABILITY_MECHANICS`; they verify both engines identify Counter Helix from drafted Berserker's Call or Troll Whirling Axes and reject unrelated status IDs. The adapter test checks event-counter source mapping, thresholds, miss semantics, upgrade gating and dataset validation.

**Scope boundary:** these are two narrowly researched status-driven relationships into one counter consumer, not complete status-family coverage. It does not activate canonical ranking or overlay recommendations. The legacy engines remain the live behavior until wider family coverage and parity checks pass.

## Implemented vertical slice C — real enemy disable to allied strong-dispel counter

`lion_impale` is an Ability Draft status fact that applies a strong-dispellable stun to enemy units. `abaddon_aphotic_shield` and `legion_commander_press_the_attack` are Ability Draft dispel facts: each applies a strong dispel to an allied target. With Lion Impale identified as an enemy pick, both the legacy `statusCounter` path and canonical `dispel_counter` composer produce both abilities as compatible cleanses.

The parity fixture also verifies the negative cases: Oracle Fortune's End is only a basic dispel and cannot clear this stun; changing Aphotic Shield's recipient side to enemy must not produce a friendly cleanse. All three abilities are confirmed in the shipped Ability Draft ability dataset. No new status fact was invented for this relationship—the test uses the already-curated stun and dispel records.

**Scope boundary:** this validates one specific strong-dispel counter path with two concrete friendly answers. It does not imply every stun is equivalent, nor does it cover all dispel exceptions, debuff immunity interactions, or ability timing.


## Implemented vertical slice D — resource, grant, and cooldown edges (Stage 3.24)

The canonical fact matcher now supports exact resource producer/consumer actions, exact ability grants, and explicit cooldown resets with target-side exclusions.

The curated source facts annotate:
- Tinker Rearm as restoring the exact `charge` resource when its channel completes.
- Earth Spirit Magnetize as granting the drafter the shared `stone_remnant` resource.
- Boulder Smash and Geomagnetic Grip as using `stone_remnant`.
- Rolling Boulder as consuming `stone_remnant`.

Resource edges require both an exact resource ID and opposite, explicit operations. They also require the same player identity; a shared friendly team side is not enough. Missing action data does not become a wildcard. Ability-grant edges require exact equality between the granted ability name and the candidate ability identity, and the same-player gate applies. The existing `excludes_reset` adapter remains explicit for Doom Devour against Tinker Rearm.

A cooldown reset edge is emitted only from a typed cooldown-interaction fact with an explicit `resets` relationship to the exact candidate ability. An exact target-side `excludes_reset` relation vetoes the edge. The current curated legacy registry contains Doom Devour's exclusion but no positive typed Rearm reset relationship; therefore, the positive reset path is covered by an isolated synthetic matcher fixture, not claimed as a legacy parity result. The Stage 3.24 Stone Remnant fixture demonstrates a canonical graph edge using the reviewed legacy facts, but the four legacy `DraftPlanKind` families do not include a resource/cooldown plan and their engines are unchanged.

**Scope boundary:** this is a canonical matcher/adapter vertical slice, not full parity for resource or cooldown behavior. It does not replace legacy plan generation and does not change score, candidate ranking, overlay payloads, IPC, or UI. Broader resource consumers, ability-grant variants, and positive reset facts still require reviewed source data.
